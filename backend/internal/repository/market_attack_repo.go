package repository

import (
	"trading-review-system/backend/internal/models"

	"gorm.io/gorm"
)

type MarketAttackRepository struct {
	db *gorm.DB // This will be quantDb
}

func NewMarketAttackRepository(db *gorm.DB) *MarketAttackRepository {
	return &MarketAttackRepository{db: db}
}

func (r *MarketAttackRepository) GetLatestTradeDate() (string, error) {
	var latest string
	err := r.db.Model(&models.StkMarketAttackLog{}).Select("MAX(trade_date)").Scan(&latest).Error
	return latest, err
}

func (r *MarketAttackRepository) GetAttackLogs(date string) ([]models.StkMarketAttackLog, error) {
	var logs []models.StkMarketAttackLog
	err := r.db.Where("trade_date = ?", date).Find(&logs).Error
	return logs, err
}

func (r *MarketAttackRepository) GetSectorStocks(date, sectorName string) ([]models.StkMarketAttackLog, error) {
	var logs []models.StkMarketAttackLog
	err := r.db.Where("trade_date = ? AND sector_name = ?", date, sectorName).Find(&logs).Error
	return logs, err
}

// KlineAmountRow carries a stock's trading amount for the requested date and the
// previous trading day, sourced from quant_db.stk_daily_kline (the source of truth
// for turnover — the log table's amount_* columns are not reliable).
type KlineAmountRow struct {
	Symbol          string  `gorm:"column:symbol"`
	AmountToday     float64 `gorm:"column:amount_today"`
	AmountYesterday float64 `gorm:"column:amount_yesterday"`
}

// GetSectorStockAmounts returns today/yesterday trading amounts for a sector's
// stocks on the given trade date, read from quant_db.stk_daily_kline.
func (r *MarketAttackRepository) GetSectorStockAmounts(date, sectorName string) (map[string]KlineAmountRow, error) {
	sql := `
		SELECT l.symbol,
			COALESCE(k.amount, 0) AS amount_today,
			COALESCE(prev.amount, 0) AS amount_yesterday
		FROM stk_market_attack_log l
		LEFT JOIN quant_db.stk_daily_kline k
			ON k.symbol COLLATE utf8mb4_unicode_ci = l.symbol COLLATE utf8mb4_unicode_ci
		   AND k.trade_date = l.trade_date
		LEFT JOIN quant_db.stk_daily_kline prev
			ON prev.symbol COLLATE utf8mb4_unicode_ci = l.symbol COLLATE utf8mb4_unicode_ci
		   AND prev.trade_date = (
				SELECT MAX(trade_date) FROM quant_db.stk_daily_kline WHERE trade_date < ?
		   )
		WHERE l.trade_date = ?
		  AND l.sector_name = ?
	`
	var rows []KlineAmountRow
	if err := r.db.Raw(sql, date, date, sectorName).Scan(&rows).Error; err != nil {
		return nil, err
	}
	result := make(map[string]KlineAmountRow, len(rows))
	for _, row := range rows {
		result[row.Symbol] = row
	}
	return result, nil
}

// GetAllStockAmounts returns today/yesterday trading amounts for every stock in
// the attack log on the given date, read from quant_db.stk_daily_kline.
func (r *MarketAttackRepository) GetAllStockAmounts(date string) (map[string]KlineAmountRow, error) {
	sql := `
		SELECT l.symbol,
			COALESCE(k.amount, 0) AS amount_today,
			COALESCE(prev.amount, 0) AS amount_yesterday
		FROM stk_market_attack_log l
		LEFT JOIN quant_db.stk_daily_kline k
			ON k.symbol COLLATE utf8mb4_unicode_ci = l.symbol COLLATE utf8mb4_unicode_ci
		   AND k.trade_date = l.trade_date
		LEFT JOIN quant_db.stk_daily_kline prev
			ON prev.symbol COLLATE utf8mb4_unicode_ci = l.symbol COLLATE utf8mb4_unicode_ci
		   AND prev.trade_date = (
				SELECT MAX(trade_date) FROM quant_db.stk_daily_kline WHERE trade_date < ?
		   )
		WHERE l.trade_date = ?
	`
	var rows []KlineAmountRow
	if err := r.db.Raw(sql, date, date).Scan(&rows).Error; err != nil {
		return nil, err
	}
	result := make(map[string]KlineAmountRow, len(rows))
	for _, row := range rows {
		result[row.Symbol] = row
	}
	return result, nil
}

// TopVolumeRow is a raw scan row for the top-volume query.
type TopVolumeRow struct {
	Symbol       string  `gorm:"column:symbol"`
	StockName    string  `gorm:"column:stock_name"`
	Close        float64 `gorm:"column:close"`
	Volume       int64   `gorm:"column:volume"`
	Amount       float64 `gorm:"column:amount"`
	TurnoverRate float64 `gorm:"column:turnover_rate"`
	PctChange    float64 `gorm:"column:pct_change"`
}

// SectorRelationRow is a row from stock_sector_relation.
type SectorRelationRow struct {
	Symbol     string `gorm:"column:symbol"`
	SectorName string `gorm:"column:sector_name"`
}

// GetTopVolumeStocks returns the top N stocks by trading amount for a given date.
func (r *MarketAttackRepository) GetTopVolumeStocks(tradeDate string, limit int) ([]TopVolumeRow, error) {
	sql := `
		SELECT
			k.symbol,
			COALESCE(f.stock_name, k.symbol) AS stock_name,
			k.close,
			k.volume,
			k.amount,
			COALESCE(k.turnover_rate, 0) AS turnover_rate,
			COALESCE(((k.close - prev.close) / NULLIF(prev.close, 0)) * 100, 0) AS pct_change
		FROM quant_db.stk_daily_kline k
		LEFT JOIN quant_db.stk_stock_fund_flow f
			ON k.symbol COLLATE utf8mb4_unicode_ci = f.symbol COLLATE utf8mb4_unicode_ci
		   AND k.trade_date = f.trade_date
		LEFT JOIN quant_db.stk_daily_kline prev
			ON k.symbol COLLATE utf8mb4_unicode_ci = prev.symbol COLLATE utf8mb4_unicode_ci
		   AND prev.trade_date = (
				SELECT DISTINCT trade_date FROM quant_db.stk_daily_kline
				WHERE trade_date < k.trade_date
				ORDER BY trade_date DESC LIMIT 1
		   )
		WHERE k.trade_date = ?
		  AND k.symbol NOT IN ('000001.SH','399001.SZ','399006.SZ','000300.SH','000852.SH')
		ORDER BY k.amount DESC
		LIMIT ?
	`
	var rows []TopVolumeRow
	if err := r.db.Raw(sql, tradeDate, limit).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// GetTopVolumeAppearances returns how many times each symbol appeared in the
// top 50 by amount over the last 30 trading days (including the given date).
func (r *MarketAttackRepository) GetTopVolumeAppearances(tradeDate string) (map[string]int, error) {
	sql := `
		WITH last30 AS (
			SELECT DISTINCT trade_date FROM quant_db.stk_daily_kline
			WHERE trade_date <= ?
			ORDER BY trade_date DESC
			LIMIT 30
		),
		daily_ranked AS (
			SELECT symbol, trade_date,
				ROW_NUMBER() OVER (PARTITION BY trade_date ORDER BY amount DESC) AS rn
			FROM quant_db.stk_daily_kline
			WHERE trade_date IN (SELECT trade_date FROM last30)
			  AND symbol NOT IN ('000001.SH','399001.SZ','399006.SZ','000300.SH','000852.SH')
		)
		SELECT symbol, COUNT(*) AS cnt
		FROM daily_ranked
		WHERE rn <= 50
		GROUP BY symbol
	`
	type countRow struct {
		Symbol string `gorm:"column:symbol"`
		Cnt    int    `gorm:"column:cnt"`
	}
	var rows []countRow
	if err := r.db.Raw(sql, tradeDate).Scan(&rows).Error; err != nil {
		return nil, err
	}
	result := make(map[string]int, len(rows))
	for _, row := range rows {
		result[row.Symbol] = row.Cnt
	}
	return result, nil
}

// GetSectorRelations returns all sector relations for the given symbols from quant_db.stock_sector_relation.
func (r *MarketAttackRepository) GetSectorRelations(symbols []string) ([]SectorRelationRow, error) {
	if len(symbols) == 0 {
		return nil, nil
	}
	var rows []SectorRelationRow
	err := r.db.Raw(
		"SELECT symbol, sector_name FROM quant_db.stock_sector_relation WHERE symbol IN ?", symbols,
	).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *MarketAttackRepository) GetHistoricalSectorStats(sectorName string, limit int) ([]models.StkMarketAttackLog, error) {
	var logs []models.StkMarketAttackLog
	// We need unique trade_date + sector_name records.
	// Since the table has symbol, we use a subquery or grouping to get the sector stats per day.
	err := r.db.Table("stk_market_attack_log").
		Select("trade_date, sector_name, MAX(sector_new_count) as sector_new_count, MAX(sector_new_amount) as sector_new_amount").
		Where("sector_name = ?", sectorName).
		Group("trade_date, sector_name").
		Order("trade_date DESC").
		Limit(limit).
		Scan(&logs).Error
	return logs, err
}

// GetLimitSummary returns top sectors by limit-up, broken-limit, and limit-down counts.
func (r *MarketAttackRepository) GetLimitSummary(tradeDate string) (limitUp, broken, limitDown []SectorCount, err error) {
	sql := `
		WITH prev AS (
			SELECT k.symbol, k.close,
				prev.close AS prev_close,
				CASE WHEN k.symbol LIKE '30%' OR k.symbol LIKE '688%' THEN 0.20 ELSE 0.10 END AS limit_pct
			FROM quant_db.stk_daily_kline k
			JOIN quant_db.stk_daily_kline prev ON k.symbol COLLATE utf8mb4_unicode_ci = prev.symbol COLLATE utf8mb4_unicode_ci
				AND prev.trade_date = (SELECT MAX(trade_date) FROM quant_db.stk_daily_kline WHERE trade_date < ?)
			WHERE k.trade_date = ?
			  AND k.symbol NOT IN ('000001.SH','399001.SZ','399006.SZ','000300.SH','000852.SH')
		),
		events AS (
			SELECT symbol, close, prev_close, limit_pct,
				((close - prev_close) / NULLIF(prev_close, 0)) * 100 AS pct_chg
			FROM prev
		),
		-- Broken limit: stock hit limit-up intraday (minute close at limit) but didn't close at limit
		hit_limit AS (
			SELECT DISTINCT m.symbol
			FROM quant_db.stk_min_kline m
			JOIN events e ON m.symbol COLLATE utf8mb4_unicode_ci = e.symbol COLLATE utf8mb4_unicode_ci
			WHERE m.trade_time >= ? AND m.trade_time < DATE_ADD(?, INTERVAL 1 DAY)
			  AND m.close >= e.prev_close * (1 + e.limit_pct - 0.005)
		),
		labeled AS (
			SELECT e.symbol,
				CASE WHEN e.pct_chg >= (e.limit_pct * 100 - 1.5) THEN 'limit_up'
				     WHEN e.pct_chg <= -(e.limit_pct * 100 - 1.5) THEN 'limit_down'
				     WHEN h.symbol IS NOT NULL AND e.pct_chg < (e.limit_pct * 100 - 1.5) THEN 'broken'
				END AS event_type
			FROM events e
			LEFT JOIN hit_limit h ON e.symbol = h.symbol
		)
		SELECT REPLACE(REPLACE(r.sector_name, '概念-', ''), '行业-', '') AS sector_name,
			l.event_type, COUNT(*) AS cnt
		FROM labeled l
		JOIN quant_db.stock_sector_relation r ON l.symbol COLLATE utf8mb4_unicode_ci = r.symbol COLLATE utf8mb4_unicode_ci
		WHERE l.event_type IS NOT NULL
		GROUP BY REPLACE(REPLACE(r.sector_name, '概念-', ''), '行业-', ''), l.event_type
	`
	type row struct {
		SectorName string `gorm:"column:sector_name"`
		EventType  string `gorm:"column:event_type"`
		Cnt        int    `gorm:"column:cnt"`
	}
	var rows []row
	if err := r.db.Raw(sql, tradeDate, tradeDate, tradeDate, tradeDate).Scan(&rows).Error; err != nil {
		return nil, nil, nil, err
	}
	for _, r := range rows {
		sc := SectorCount{SectorName: r.SectorName, Count: r.Cnt}
		switch r.EventType {
		case "limit_up":
			limitUp = append(limitUp, sc)
		case "broken":
			broken = append(broken, sc)
		case "limit_down":
			limitDown = append(limitDown, sc)
		}
	}
	return limitUp, broken, limitDown, nil
}

// LimitStockRow holds a single stock with its limit event info.
type LimitStockRow struct {
	Symbol    string  `gorm:"column:symbol"`
	StockName string  `gorm:"column:stock_name"`
	Close     float64 `gorm:"column:close"`
	PctChg    float64 `gorm:"column:pct_chg"`
	EventType string  `gorm:"column:event_type"`
}

// GetLimitStocksBySector returns individual stocks for a sector and event type.
func (r *MarketAttackRepository) GetLimitStocksBySector(tradeDate, sectorName, eventType string) ([]LimitStockRow, error) {
	sql := `
		WITH prev AS (
			SELECT k.symbol, COALESCE(f.stock_name, k.symbol) AS stock_name, k.close,
				prev.close AS prev_close,
				CASE WHEN k.symbol LIKE '30%' OR k.symbol LIKE '688%' THEN 0.20 ELSE 0.10 END AS limit_pct
			FROM quant_db.stk_daily_kline k
			JOIN quant_db.stk_daily_kline prev ON k.symbol COLLATE utf8mb4_unicode_ci = prev.symbol COLLATE utf8mb4_unicode_ci
				AND prev.trade_date = (SELECT MAX(trade_date) FROM quant_db.stk_daily_kline WHERE trade_date < ?)
			LEFT JOIN quant_db.stk_stock_fund_flow f ON k.symbol COLLATE utf8mb4_unicode_ci = f.symbol COLLATE utf8mb4_unicode_ci AND k.trade_date = f.trade_date
			WHERE k.trade_date = ?
			  AND k.symbol NOT IN ('000001.SH','399001.SZ','399006.SZ','000300.SH','000852.SH')
		),
		events AS (
			SELECT symbol, stock_name, close, prev_close, limit_pct,
				((close - prev_close) / NULLIF(prev_close, 0)) * 100 AS pct_chg
			FROM prev
		),
		hit_limit AS (
			SELECT DISTINCT m.symbol
			FROM quant_db.stk_min_kline m
			JOIN events e ON m.symbol COLLATE utf8mb4_unicode_ci = e.symbol COLLATE utf8mb4_unicode_ci
			WHERE m.trade_time >= ? AND m.trade_time < DATE_ADD(?, INTERVAL 1 DAY)
			  AND m.close >= e.prev_close * (1 + e.limit_pct - 0.005)
		),
		labeled AS (
			SELECT e.*,
				CASE WHEN e.pct_chg >= (e.limit_pct * 100 - 1.5) THEN 'limit_up'
				     WHEN e.pct_chg <= -(e.limit_pct * 100 - 1.5) THEN 'limit_down'
				     WHEN h.symbol IS NOT NULL AND e.pct_chg < (e.limit_pct * 100 - 1.5) THEN 'broken'
				END AS event_type
			FROM events e
			LEFT JOIN hit_limit h ON e.symbol = h.symbol
		)
		SELECT l.symbol, l.stock_name, l.close, l.pct_chg, l.event_type
		FROM labeled l
		JOIN quant_db.stock_sector_relation r ON l.symbol COLLATE utf8mb4_unicode_ci = r.symbol COLLATE utf8mb4_unicode_ci
		WHERE l.event_type = ?
		  AND (r.sector_name = ? OR REPLACE(REPLACE(r.sector_name, '概念-', ''), '行业-', '') = ?)
		ORDER BY ABS(l.pct_chg) DESC
	`
	var rows []LimitStockRow
	if err := r.db.Raw(sql, tradeDate, tradeDate, tradeDate, tradeDate, eventType, sectorName, sectorName).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// GetLimitStocksAll returns every stock whose daily close is at its price limit
// (涨停) / below its price-limit floor (跌停) for the given event type, across
// all sectors. It compares the close against the exact limit price
// ROUND(prev_close * (1 ± ratio), 2) so it matches the market-breadth 涨停/跌停
// counts, and deliberately avoids the intraday minute-kline join and the sector
// relation join (both unnecessary — and slow / row-duplicating — here).
func (r *MarketAttackRepository) GetLimitStocksAll(tradeDate, eventType string) ([]LimitStockRow, error) {
	sql := `
		WITH r AS (
			SELECT k.symbol, COALESCE(f.stock_name, k.symbol) AS stock_name, k.close,
				prev.close AS prev_close,
				((k.close - prev.close) / NULLIF(prev.close, 0)) * 100 AS pct_chg,
				CASE WHEN k.symbol LIKE '30%' OR k.symbol LIKE '688%' THEN 0.20 ELSE 0.10 END AS ratio
			FROM quant_db.stk_daily_kline k
			JOIN quant_db.stk_daily_kline prev
				ON k.symbol COLLATE utf8mb4_unicode_ci = prev.symbol COLLATE utf8mb4_unicode_ci
			   AND prev.trade_date = (SELECT MAX(trade_date) FROM quant_db.stk_daily_kline WHERE trade_date < ?)
			LEFT JOIN quant_db.stk_stock_fund_flow f
				ON k.symbol COLLATE utf8mb4_unicode_ci = f.symbol COLLATE utf8mb4_unicode_ci
			   AND k.trade_date = f.trade_date
			WHERE k.trade_date = ?
			  AND k.symbol NOT IN ('000001.SH','399001.SZ','399006.SZ','000300.SH','000852.SH')
		)
		SELECT symbol, stock_name, close, pct_chg, ? AS event_type
		FROM r
		WHERE (? = 'limit_up'   AND close >= ROUND(prev_close * (1 + ratio), 2))
		   OR (? = 'limit_down' AND close <= ROUND(prev_close * (1 - ratio), 2))
		ORDER BY ABS(pct_chg) DESC
	`
	var rows []LimitStockRow
	if err := r.db.Raw(sql, tradeDate, tradeDate, eventType, eventType, eventType).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// LimitBoardRow is a limit-up stock with its consecutive-board count (连板数).
type LimitBoardRow struct {
	Symbol     string  `gorm:"column:symbol"`
	StockName  string  `gorm:"column:stock_name"`
	Close      float64 `gorm:"column:close"`
	PctChg     float64 `gorm:"column:pct_chg"`
	BoardCount int     `gorm:"column:board_count"`
}

// GetLimitBoardStocks returns every stock that closed limit-up today, together
// with its consecutive limit-up board count (number of consecutive trading days
// ending today on which it closed at/near limit-up). Sorted by board count desc.
func (r *MarketAttackRepository) GetLimitBoardStocks(tradeDate string) ([]LimitBoardRow, error) {
	sql := `
		WITH recent_dates AS (
			SELECT trade_date FROM quant_db.stk_daily_kline
			WHERE trade_date <= ?
			GROUP BY trade_date
			ORDER BY trade_date DESC
			LIMIT 30
		),
		k AS (
			SELECT k.symbol, k.trade_date, k.close,
				LAG(k.close) OVER (PARTITION BY k.symbol ORDER BY k.trade_date) AS prev_close,
				CASE WHEN k.symbol LIKE '30%' OR k.symbol LIKE '688%' THEN 0.20 ELSE 0.10 END AS limit_pct
			FROM quant_db.stk_daily_kline k
			JOIN recent_dates d ON d.trade_date = k.trade_date
			WHERE k.symbol NOT IN ('000001.SH','399001.SZ','399006.SZ','000300.SH','000852.SH')
		),
		r AS (
			SELECT symbol, trade_date, close,
				(close - prev_close) / NULLIF(prev_close, 0) * 100 AS pct_chg,
				limit_pct,
				CASE WHEN close >= ROUND(prev_close * (1 + limit_pct), 2) THEN 1 ELSE 0 END AS is_lu
			FROM k
			WHERE prev_close IS NOT NULL
		),
		ranked AS (
			SELECT symbol, trade_date, close, pct_chg, is_lu,
				ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY trade_date DESC) AS rn
			FROM r
		),
		run_end AS (
			SELECT symbol,
				MIN(CASE WHEN is_lu = 0 THEN rn END) AS first_miss,
				MAX(rn) AS max_rn
			FROM ranked
			GROUP BY symbol
		)
		SELECT t.symbol, COALESCE(f.stock_name, t.symbol) AS stock_name, t.close, t.pct_chg,
			COALESCE(ru.first_miss, ru.max_rn + 1) - 1 AS board_count
		FROM ranked t
		JOIN run_end ru ON ru.symbol = t.symbol
		LEFT JOIN quant_db.stk_stock_fund_flow f
			ON f.symbol COLLATE utf8mb4_unicode_ci = t.symbol COLLATE utf8mb4_unicode_ci
		   AND f.trade_date = ?
		WHERE t.rn = 1 AND t.is_lu = 1
		ORDER BY board_count DESC, pct_chg DESC
	`
	var rows []LimitBoardRow
	if err := r.db.Raw(sql, tradeDate, tradeDate).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// SectorCount holds a sector name and count.
type SectorCount struct {
	SectorName string `gorm:"column:sector_name"`
	Count      int    `gorm:"column:cnt"`
}

// SectorVolumeRow is a raw scan row for the sector volume-expansion (AR) ranking.
type SectorVolumeRow struct {
	SectorName    string  `gorm:"column:sector_name"`
	AmountToday   float64 `gorm:"column:amount_today"`
	AmountMA20    float64 `gorm:"column:amount_ma20"`
	StockCount    int     `gorm:"column:stock_cnt"`
	AR            float64 `gorm:"column:ar"`
	IsFirstBlowup int     `gorm:"column:is_first_blowup"`
}

// GetSectorVolumeRanking returns sectors whose AR (= today's turnover ÷ the
// previous 20 trading days' average turnover) exceeds the expansion threshold.
// Sector turnover is summed from quant_db.stk_daily_kline via
// quant_db.stock_sector_relation; only sectors with more than 10 constituent
// stocks are considered. is_first_blowup marks sectors that had no prior
// AR-above-threshold day in the previous 20 trading days (20日内初次放量).
func (r *MarketAttackRepository) GetSectorVolumeRanking(tradeDate string, limit int) ([]SectorVolumeRow, error) {
	sql := `
		WITH dates AS (
			SELECT trade_date, ROW_NUMBER() OVER (ORDER BY trade_date DESC) AS rn
			FROM (SELECT DISTINCT trade_date FROM quant_db.stk_daily_kline WHERE trade_date <= ?) d
		),
		sector_daily AS (
			SELECT d.rn,
			       REPLACE(REPLACE(r.sector_name,'概念-',''),'行业-','') AS sector_name,
			       k.trade_date,
			       SUM(k.amount) AS sector_amount,
			       COUNT(DISTINCT k.symbol) AS stock_cnt
			FROM quant_db.stk_daily_kline k
			JOIN quant_db.stock_sector_relation r
				ON k.symbol COLLATE utf8mb4_unicode_ci = r.symbol COLLATE utf8mb4_unicode_ci
			JOIN dates d ON k.trade_date = d.trade_date
			WHERE d.rn BETWEEN 1 AND 41
			  AND k.symbol NOT IN ('000001.SH','399001.SZ','399006.SZ','000300.SH','000852.SH')
			GROUP BY d.rn, REPLACE(REPLACE(r.sector_name,'概念-',''),'行业-',''), k.trade_date
		),
		ar_series AS (
			SELECT sector_name, rn, sector_amount, stock_cnt,
			       AVG(sector_amount) OVER (
			           PARTITION BY sector_name ORDER BY trade_date
			           ROWS BETWEEN 20 PRECEDING AND 1 PRECEDING
			       ) AS ma20
			FROM sector_daily
		),
		with_ar AS (
			SELECT sector_name, rn, sector_amount, stock_cnt, ma20,
			       sector_amount / NULLIF(ma20, 0) AS ar
			FROM ar_series
		)
		SELECT t.sector_name,
		       t.sector_amount AS amount_today,
		       t.ma20 AS amount_ma20,
		       t.stock_cnt,
		       t.ar,
		       CASE WHEN p.prior_blowups IS NULL THEN 1 ELSE 0 END AS is_first_blowup
		FROM with_ar t
		LEFT JOIN (
			SELECT sector_name, COUNT(*) AS prior_blowups
			FROM with_ar
			WHERE rn BETWEEN 2 AND 21 AND ar > 1.2
			GROUP BY sector_name
		) p ON t.sector_name = p.sector_name
		WHERE t.rn = 1
		  AND t.ar > 1.2
		  AND t.stock_cnt > 10
		ORDER BY t.ar DESC
		LIMIT ?
	`
	var rows []SectorVolumeRow
	if err := r.db.Raw(sql, tradeDate, limit).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}
