package repository

import (
	"gorm.io/gorm"

	"trading-review-system/backend/internal/models"
)

// EtfRepository reads ETF metadata and daily klines from quant_db. Both tables
// are external and read-only; nothing here migrates them.
type EtfRepository struct {
	quantDb *gorm.DB
}

func NewEtfRepository(quantDb *gorm.DB) *EtfRepository {
	return &EtfRepository{quantDb: quantDb}
}

// EtfKlineRow is one daily bar of an ETF. Nullable columns are coalesced to a
// zero value in SQL so plain Go types scan cleanly.
type EtfKlineRow struct {
	Symbol    string  `gorm:"column:symbol"`
	TradeDate string  `gorm:"column:trade_date"`
	Open      float64 `gorm:"column:open"`
	High      float64 `gorm:"column:high"`
	Low       float64 `gorm:"column:low"`
	Close     float64 `gorm:"column:close"`
	Volume    int64   `gorm:"column:volume"`
	Amount    float64 `gorm:"column:amount"`
}

const etfKlineSelect = `symbol, trade_date, open, high, low, close, volume, amount`

// GetLatestTradeDate returns the most recent trade_date in stk_etf_daily_kline.
func (r *EtfRepository) GetLatestTradeDate() (string, error) {
	var date string
	err := r.quantDb.Raw(`SELECT MAX(trade_date) FROM stk_etf_daily_kline`).Scan(&date).Error
	if err != nil {
		return "", err
	}
	return normalizeDate(date), nil
}

// GetRecentTradeDates returns the last n distinct trade dates on or before
// endDate, in ascending order (oldest first).
func (r *EtfRepository) GetRecentTradeDates(endDate string, n int) ([]string, error) {
	var dates []string
	err := r.quantDb.Raw(`
		SELECT trade_date FROM (
			SELECT DISTINCT trade_date FROM stk_etf_daily_kline
			WHERE trade_date <= ? ORDER BY trade_date DESC LIMIT ?
		) t ORDER BY trade_date ASC
	`, endDate, n).Scan(&dates).Error
	if err != nil {
		return nil, err
	}
	for i := range dates {
		dates[i] = normalizeDate(dates[i])
	}
	return dates, nil
}

// GetAllEtfInfo returns every row of stk_etf_info (nullable metadata coalesced).
func (r *EtfRepository) GetAllEtfInfo() ([]models.EtfInfo, error) {
	var rows []models.EtfInfo
	err := r.quantDb.Raw(`
		SELECT symbol, name,
			COALESCE(etf_type, '')      AS etf_type,
			COALESCE(etf_sub_type, '')  AS etf_sub_type,
			COALESCE(industry_name, '') AS industry_name,
			COALESCE(exchange, '')      AS exchange
		FROM stk_etf_info
		ORDER BY symbol
	`).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	return rows, nil
}

// GetKlineWindow returns symbol → ascending kline rows for the given dates.
func (r *EtfRepository) GetKlineWindow(dates []string) (map[string][]EtfKlineRow, error) {
	out := make(map[string][]EtfKlineRow)
	if len(dates) == 0 {
		return out, nil
	}
	var rows []EtfKlineRow
	err := r.quantDb.Raw(`
		SELECT `+etfKlineSelect+`
		FROM stk_etf_daily_kline
		WHERE trade_date IN ? AND close IS NOT NULL
		ORDER BY symbol ASC, trade_date ASC
	`, dates).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, rw := range rows {
		rw.TradeDate = normalizeDate(rw.TradeDate)
		out[rw.Symbol] = append(out[rw.Symbol], rw)
	}
	return out, nil
}

// GetSymbolKline returns the last `days` ascending kline rows for one symbol.
func (r *EtfRepository) GetSymbolKline(symbol string, days int) ([]EtfKlineRow, error) {
	var rows []EtfKlineRow
	err := r.quantDb.Raw(`
		SELECT * FROM (
			SELECT `+etfKlineSelect+`
			FROM stk_etf_daily_kline
			WHERE symbol = ? AND close IS NOT NULL
			ORDER BY trade_date DESC LIMIT ?
		) t ORDER BY trade_date ASC
	`, symbol, days).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for i := range rows {
		rows[i].TradeDate = normalizeDate(rows[i].TradeDate)
	}
	return rows, nil
}

// GetMeta returns the distinct filter values for the ranking/overview filters.
func (r *EtfRepository) GetMeta() (etfTypes, etfSubTypes, industryNames []string, err error) {
	if err = r.quantDb.Raw(
		`SELECT DISTINCT etf_type FROM stk_etf_info WHERE etf_type IS NOT NULL AND etf_type <> '' ORDER BY etf_type`,
	).Scan(&etfTypes).Error; err != nil {
		return nil, nil, nil, err
	}
	if err = r.quantDb.Raw(
		`SELECT DISTINCT etf_sub_type FROM stk_etf_info WHERE etf_sub_type IS NOT NULL AND etf_sub_type <> '' ORDER BY etf_sub_type`,
	).Scan(&etfSubTypes).Error; err != nil {
		return nil, nil, nil, err
	}
	if err = r.quantDb.Raw(
		`SELECT DISTINCT industry_name FROM stk_etf_info WHERE industry_name IS NOT NULL AND industry_name <> '' ORDER BY industry_name`,
	).Scan(&industryNames).Error; err != nil {
		return nil, nil, nil, err
	}
	return etfTypes, etfSubTypes, industryNames, nil
}

// ============================================================
// 宽基ETF资金行为监控 — read-only over the pre-computed result tables.
// ============================================================

// EtfCapitalMarketRow mirrors one row of etf_market_capital_monitor.
type EtfCapitalMarketRow struct {
	TradeDate           string  `gorm:"column:trade_date"`
	EtfCount            int     `gorm:"column:etf_count"`
	ActiveIndexCount    int     `gorm:"column:active_index_count"`
	AbnormalVolumeCount int     `gorm:"column:abnormal_volume_count"`
	SupportCount        int     `gorm:"column:support_count"`
	SellPressureCount   int     `gorm:"column:sell_pressure_count"`
	SupportScore        float64 `gorm:"column:support_score"`
	SellPressureScore   float64 `gorm:"column:sell_pressure_score"`
	MarketSignal        string  `gorm:"column:market_signal"`
	MarketDescription   string  `gorm:"column:market_description"`
}

// EtfCapitalMarketHistoryRow is one point of the market score trend.
type EtfCapitalMarketHistoryRow struct {
	TradeDate         string  `gorm:"column:trade_date"`
	SupportScore      float64 `gorm:"column:support_score"`
	SellPressureScore float64 `gorm:"column:sell_pressure_score"`
	SupportCount      int     `gorm:"column:support_count"`
	SellPressureCount int     `gorm:"column:sell_pressure_count"`
	MarketSignal      string  `gorm:"column:market_signal"`
}

// EtfCapitalMonitorRow is one ETF row of the capital-behavior detail table.
type EtfCapitalMonitorRow struct {
	Symbol            string  `gorm:"column:symbol"`
	Name              string  `gorm:"column:name"`
	IndexGroup        string  `gorm:"column:index_group"`
	IndexName         string  `gorm:"column:index_name"`
	IsCore            int     `gorm:"column:is_core"`
	Weight            float64 `gorm:"column:weight"`
	Amount            float64 `gorm:"column:amount"`
	AmountMa20        float64 `gorm:"column:amount_ma20"`
	AmountRatio       float64 `gorm:"column:amount_ratio"`
	ChangePct         float64 `gorm:"column:change_pct"`
	ClosePosition     float64 `gorm:"column:close_position"`
	RelativeStrength  float64 `gorm:"column:relative_strength"`
	SupportScore      float64 `gorm:"column:support_score"`
	SellPressureScore float64 `gorm:"column:sell_pressure_score"`
	SignalCode        string  `gorm:"column:signal_code"`
	SignalDesc        string  `gorm:"column:signal_desc"`
}

// GetCapitalMarketLatest returns the most recent trade_date in
// etf_market_capital_monitor (formatted as YYYY-MM-DD).
func (r *EtfRepository) GetCapitalMarketLatest() (string, error) {
	var date string
	err := r.quantDb.Raw(
		`SELECT DATE_FORMAT(MAX(trade_date), '%Y-%m-%d') FROM etf_market_capital_monitor`,
	).Scan(&date).Error
	if err != nil {
		return "", err
	}
	return date, nil
}

// GetCapitalMarket returns the market summary row for one trade date.
func (r *EtfRepository) GetCapitalMarket(tradeDate string) (*EtfCapitalMarketRow, error) {
	var row EtfCapitalMarketRow
	err := r.quantDb.Raw(`
		SELECT DATE_FORMAT(trade_date, '%Y-%m-%d') AS trade_date,
			COALESCE(etf_count, 0)             AS etf_count,
			COALESCE(active_index_count, 0)    AS active_index_count,
			COALESCE(abnormal_volume_count, 0) AS abnormal_volume_count,
			COALESCE(support_count, 0)         AS support_count,
			COALESCE(sell_pressure_count, 0)   AS sell_pressure_count,
			COALESCE(support_score, 0)         AS support_score,
			COALESCE(sell_pressure_score, 0)   AS sell_pressure_score,
			COALESCE(market_signal, '')        AS market_signal,
			COALESCE(market_description, '')   AS market_description
		FROM etf_market_capital_monitor
		WHERE trade_date = ?
	`, tradeDate).Scan(&row).Error
	if err != nil {
		return nil, err
	}
	return &row, nil
}

// GetCapitalMarketHistory returns the last `limit` market summary rows in
// ascending date order for the trend chart.
func (r *EtfRepository) GetCapitalMarketHistory(limit int) ([]EtfCapitalMarketHistoryRow, error) {
	var rows []EtfCapitalMarketHistoryRow
	err := r.quantDb.Raw(`
		SELECT * FROM (
			SELECT DATE_FORMAT(trade_date, '%Y-%m-%d') AS trade_date,
				COALESCE(support_score, 0)       AS support_score,
				COALESCE(sell_pressure_score, 0) AS sell_pressure_score,
				COALESCE(support_count, 0)       AS support_count,
				COALESCE(sell_pressure_count, 0) AS sell_pressure_count,
				COALESCE(market_signal, '')      AS market_signal
			FROM etf_market_capital_monitor
			ORDER BY trade_date DESC LIMIT ?
		) t ORDER BY trade_date ASC
	`, limit).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	return rows, nil
}

// GetCapitalMonitorEtfs returns per-ETF capital-behavior rows for one trade date,
// enriched with name/core/weight/index from the monitor pool.
func (r *EtfRepository) GetCapitalMonitorEtfs(tradeDate string) ([]EtfCapitalMonitorRow, error) {
	var rows []EtfCapitalMonitorRow
	err := r.quantDb.Raw(`
		SELECT m.symbol,
			COALESCE(p.etf_name, m.symbol) AS name,
			m.index_group,
			COALESCE(p.index_name, '') AS index_name,
			COALESCE(p.is_core, 0) AS is_core,
			COALESCE(p.weight, 1) AS weight,
			COALESCE(m.amount, 0) AS amount,
			COALESCE(m.amount_ma20, 0) AS amount_ma20,
			COALESCE(m.amount_ratio, 0) AS amount_ratio,
			COALESCE(m.change_pct, 0) AS change_pct,
			COALESCE(m.close_position, 0) AS close_position,
			COALESCE(m.relative_strength, 0) AS relative_strength,
			COALESCE(m.support_score, 0) AS support_score,
			COALESCE(m.sell_pressure_score, 0) AS sell_pressure_score,
			COALESCE(m.signal_code, '') AS signal_code,
			COALESCE(m.signal_desc, '') AS signal_desc
		FROM etf_capital_monitor m
		LEFT JOIN etf_monitor_pool p
			ON p.symbol COLLATE utf8mb4_unicode_ci = m.symbol COLLATE utf8mb4_unicode_ci
		   AND p.monitor_type = 'broad'
		WHERE m.trade_date = ?
		ORDER BY m.index_group, m.symbol
	`, tradeDate).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	return rows, nil
}
