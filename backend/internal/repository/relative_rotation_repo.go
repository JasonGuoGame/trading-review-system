package repository

import "gorm.io/gorm"

// RelativeRotationRepository reads sector turnover from quant_db to build the
// 相对轮动 (sector capital momentum drift) radar.
type RelativeRotationRepository struct {
	quantDb *gorm.DB
}

func NewRelativeRotationRepository(quantDb *gorm.DB) *RelativeRotationRepository {
	return &RelativeRotationRepository{quantDb: quantDb}
}

// GetLatestTradeDate returns the most recent trade_date in stk_daily_kline.
func (r *RelativeRotationRepository) GetLatestTradeDate() (string, error) {
	var date string
	err := r.quantDb.Raw(`SELECT MAX(trade_date) FROM quant_db.stk_daily_kline`).Scan(&date).Error
	if err != nil {
		return "", err
	}
	return normalizeDate(date), nil
}

// SectorNameRow is one selectable sector name plus its constituent stock count.
type SectorNameRow struct {
	SectorName string `gorm:"column:sector_name"`
	StockCnt   int    `gorm:"column:stock_cnt"`
}

// ListSectorNames returns every distinct sector (prefixes stripped) and its
// constituent stock count, for the manual sector picker.
func (r *RelativeRotationRepository) ListSectorNames() ([]SectorNameRow, error) {
	sql := `
		SELECT REPLACE(REPLACE(sector_name,'概念-',''),'行业-','') AS sector_name,
		       COUNT(DISTINCT symbol) AS stock_cnt
		FROM quant_db.stock_sector_relation
		GROUP BY sector_name
		ORDER BY sector_name
	`
	var rows []SectorNameRow
	if err := r.quantDb.Raw(sql).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// SectorDailyRow is one sector's amount, pct change and stock count on a day.
type SectorDailyRow struct {
	SectorName string  `gorm:"column:sector_name"`
	TradeDate  string  `gorm:"column:trade_date"`
	Amount     float64 `gorm:"column:amount"`
	PctChange  float64 `gorm:"column:pct_change"`
	StockCnt   int     `gorm:"column:stock_cnt"`
}

// GetSectorDailyAmounts returns, for the last `days` trading dates up to endDate,
// each requested sector's daily turnover, amount-weighted pct change and
// constituent count. Sector turnover is summed from stk_daily_kline via
// stock_sector_relation. When sectors is empty, no rows are returned.
//
// The query is deliberately driven from the requested sectors' symbols (the
// target_symbols CTE) so the heavy kline scan + LAG + relation join only ever
// touches a few hundred symbols instead of aggregating every sector in the DB.
// The trading-day window is resolved into concrete min/max bounds first, so the
// kline read uses the (symbol, trade_date) primary-key range scan.
func (r *RelativeRotationRepository) GetSectorDailyAmounts(endDate string, days int, sectors []string) ([]SectorDailyRow, error) {
	if len(sectors) == 0 {
		return []SectorDailyRow{}, nil
	}

	// Resolve the last `days` trading-date bounds up to endDate.
	var minD, maxD string
	if err := r.quantDb.Raw(`
		SELECT MIN(trade_date), MAX(trade_date)
		FROM (
			SELECT DISTINCT trade_date FROM quant_db.stk_daily_kline
			WHERE trade_date <= ?
			ORDER BY trade_date DESC
			LIMIT ?
		) t
	`, endDate, days).Row().Scan(&minD, &maxD); err != nil {
		return nil, err
	}
	minD, maxD = normalizeDate(minD), normalizeDate(maxD)
	if minD == "" || maxD == "" {
		return []SectorDailyRow{}, nil
	}

	sql := `
		WITH target_symbols AS (
			SELECT DISTINCT symbol
			FROM quant_db.stock_sector_relation
			WHERE REPLACE(REPLACE(sector_name,'概念-',''),'行业-','') IN ?
		)
		SELECT REPLACE(REPLACE(r.sector_name,'概念-',''),'行业-','') AS sector_name,
		       s.trade_date,
		       COALESCE(SUM(s.amount), 0) AS amount,
		       COALESCE(SUM(s.amount * (s.close - s.prev_close) / NULLIF(s.prev_close, 0)) / NULLIF(SUM(s.amount), 0) * 100, 0) AS pct_change,
		       COUNT(DISTINCT s.symbol) AS stock_cnt
		FROM (
			SELECT s.symbol, s.trade_date, s.close, s.amount,
			       LAG(s.close) OVER (PARTITION BY s.symbol ORDER BY s.trade_date) AS prev_close
			FROM target_symbols t
			STRAIGHT_JOIN quant_db.stk_daily_kline s
				ON s.symbol = t.symbol AND s.trade_date BETWEEN ? AND ?
		) s
		JOIN quant_db.stock_sector_relation r ON s.symbol = r.symbol
		WHERE REPLACE(REPLACE(r.sector_name,'概念-',''),'行业-','') IN ?
		GROUP BY sector_name, s.trade_date
		ORDER BY s.trade_date ASC, amount DESC
	`
	var rows []SectorDailyRow
	if err := r.quantDb.Raw(sql, sectors, minD, maxD, sectors).Scan(&rows).Error; err != nil {
		return nil, err
	}
	for i := range rows {
		rows[i].TradeDate = normalizeDate(rows[i].TradeDate)
	}
	return rows, nil
}

// GetMarketAmountTotals returns total market turnover (summed over unique
// symbols, so no double-counting across sectors) for each of the last `days`
// trading dates up to endDate. Served by the covering index idx_date_amount.
func (r *RelativeRotationRepository) GetMarketAmountTotals(endDate string, days int) (map[string]float64, error) {
	sql := `
		SELECT trade_date, SUM(amount) AS total_amount
		FROM quant_db.stk_daily_kline
		WHERE trade_date <= ?
		  AND symbol NOT IN ('000001.SH','399001.SZ','399006.SZ','000300.SH','000852.SH')
		GROUP BY trade_date
		ORDER BY trade_date DESC
		LIMIT ?
	`
	type row struct {
		TradeDate string  `gorm:"column:trade_date"`
		Total     float64 `gorm:"column:total_amount"`
	}
	var rows []row
	if err := r.quantDb.Raw(sql, endDate, days).Scan(&rows).Error; err != nil {
		return nil, err
	}
	out := make(map[string]float64, len(rows))
	for _, r := range rows {
		out[normalizeDate(r.TradeDate)] = r.Total
	}
	return out, nil
}
