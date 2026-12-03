package dto

// ============================================================
// 1. 连强信号 — Consistent Strength
// ============================================================

// ConsistentStrengthItem represents a sector that appeared in top-N ranks
// for 3+ days over the past 7 trading days.
type ConsistentStrengthItem struct {
	SectorName     string `json:"sector_name"`
	StrongDays     int    `json:"strong_days"`      // count of days in top 15 (max from both sources)
	RecentRanks    []*int `json:"recent_ranks"`     // rank_pos for last 5 trading days (index 0 = oldest, 4 = newest)
	Source         string `json:"source"`           // "sector_score" or "sector_breadth"
	IsNew          bool   `json:"is_new"`           // not in yesterday's list
	High20dCount   int    `json:"high_20d_count"`   // 20日新高数量
	High60dCount   int    `json:"high_60d_count"`   // 60日新高数量
	High250dCount  int    `json:"high_250d_count"`  // 250日新高数量
	High20dPrev    int    `json:"high_20d_prev"`    // 上一交易日20日新高数量
	High60dPrev    int    `json:"high_60d_prev"`    // 上一交易日60日新高数量
	High250dPrev   int    `json:"high_250d_prev"`   // 上一交易日250日新高数量
	LeaderCount30d int    `json:"leader_count_30d"` // 最近30个交易日排名前15(rank_pos≤15)的次数
}

// ============================================================
// 2. 新面孔信号 — New Faces
// ============================================================

// NewFaceItem represents a sector that jumped from rank>30 to top 10 today.
type NewFaceItem struct {
	SectorName    string `json:"sector_name"`
	TodayRank     int    `json:"today_rank"`
	YesterdayRank int    `json:"yesterday_rank"`
	RankJump      int    `json:"rank_jump"` // yesterday_rank - today_rank (positive = jumped up)
	Source        string `json:"source"`    // "sector_score" or "sector_breadth"
}

// ============================================================
// 3. 冰点回升信号 — Ice Recovery
// ============================================================

// IceRecoveryItem represents a sector where today's red_rate >= 80
// but the max red_rate over the previous 5 days was < 25.
type IceRecoveryItem struct {
	SectorName  string    `json:"sector_name"`
	RedRate     float64   `json:"red_rate"`
	Prev5dMax   float64   `json:"prev_5d_max"`   // max red_rate in the previous 5 days
	Prev5dRates []float64 `json:"prev_5d_rates"` // red_rate for each of the last 5 days (oldest first)
}

// ============================================================
// 4. 背离信号 — Divergence / Sentiment Scale
// ============================================================

// DivergenceTrendPoint is one day's divergence summary.
type DivergenceTrendPoint struct {
	TradeDate       string  `json:"trade_date"`
	BroadAvgRate    float64 `json:"broad_avg_rate"`    // avg red_rate across broad-type sectors
	IndustryAvgRate float64 `json:"industry_avg_rate"` // avg red_rate across industry-type sectors
	IndustryMedRate float64 `json:"industry_med_rate"` // median red_rate across industry-type sectors
	HotSectorsCount int     `json:"hot_sectors_count"` // count of industry sectors with red_rate >= 80
	TotalSectors    int     `json:"total_sectors"`     // total industry sectors that day
	MarketHeatPct   float64 `json:"market_heat_pct"`   // (hot_sectors / total) * 100
}

// DivergenceResponse is the full divergence signal response.
type DivergenceResponse struct {
	Trend        []DivergenceTrendPoint `json:"trend"`
	LatestStatus *DivergenceTrendPoint  `json:"latest_status"`
	Warning      string                 `json:"warning"` // 风险提示: "healthy" / "fake_prosperity" / "undercurrent"
}

// ============================================================
// 5. 资金抱团度 — Capital Concentration
// ============================================================

// ConcentrationItem is a large sector (>=20 stocks) with red_rate >= 85.
type ConcentrationItem struct {
	SectorName    string  `json:"sector_name"`
	RedRate       float64 `json:"red_rate"`
	TotalStocks   int     `json:"total_stocks"`
	High20dCount  int     `json:"high_20d_count"`
	High60dCount  int     `json:"high_60d_count"`
	High250dCount int     `json:"high_250d_count"`
	High20dPrev   int     `json:"high_20d_prev"`
	High60dPrev   int     `json:"high_60d_prev"`
	High250dPrev  int     `json:"high_250d_prev"`
}

// ============================================================
// Aggregated response for the full page
// ============================================================

// TopSectorItem is a simple sector-rank row for the leaderboard.
type TopSectorItem struct {
	SectorName          string  `json:"sector_name"`
	RankPos             int     `json:"rank_pos"`
	Score               float64 `json:"score"`                 // total_score (scores) or red_rate (breadth)
	TopStock            string  `json:"top_stock"`             // highest-volume stock in this sector
	AvgPctChange        float64 `json:"avg_pct_change"`        // 板块成分股平均涨跌幅(%)（仅评分排名）
	MoneyScore          float64 `json:"money_score"`           // 资金得分（仅评分排名）
	ProfitScore         float64 `json:"profit_score"`          // 赚钱效应得分（仅评分排名）
	LeaderScore         float64 `json:"leader_score"`          // 龙头强度得分（仅评分排名）
	AttackScore         float64 `json:"attack_score"`          // 攻击得分（仅评分排名）
	ContinuityScore     float64 `json:"continuity_score"`      // 持续性得分（仅评分排名）
	AmountRatio         float64 `json:"amount_ratio"`          // 成交额占全市场比例(%)（仅宽度排名）
	AmountRatioQuantile float64 `json:"amount_ratio_quantile"` // amount_ratio 在全部数据中的分位数(0-100)（仅宽度排名）
}

// RisingSectorItem is a sector that rose in rank from morning to afternoon.
type RisingSectorItem struct {
	SectorName    string `json:"sector_name"`
	Source        string `json:"source"` // "sector_score" or "sector_breadth"
	Rise          int    `json:"rise"`   // 上升位次（正数）
	MorningRank   *int   `json:"morning_rank"`
	AfternoonRank *int   `json:"afternoon_rank"`
}

// FallingSectorItem is a sector that fell in rank from morning to afternoon.
type FallingSectorItem struct {
	SectorName    string `json:"sector_name"`
	Source        string `json:"source"` // "sector_score" or "sector_breadth"
	Fall          int    `json:"fall"`   // 下降位次（正数）
	MorningRank   *int   `json:"morning_rank"`
	AfternoonRank *int   `json:"afternoon_rank"`
}

// SectorSentimentFullResponse combines all signals.
type SectorSentimentFullResponse struct {
	TradeDate          string                   `json:"trade_date"`
	ConsistentScores   []ConsistentStrengthItem `json:"consistent_scores"`
	ConsistentBreadths []ConsistentStrengthItem `json:"consistent_breadths"`
	NewFaces           []NewFaceItem            `json:"new_faces"`
	IceRecovery        []IceRecoveryItem        `json:"ice_recovery"`
	Divergence         *DivergenceResponse      `json:"divergence"`
	Concentration      []ConcentrationItem      `json:"concentration"`
	ClimbingSectors    []ClimbingSectorItem     `json:"climbing_sectors"`
	TopScores          []TopSectorItem          `json:"top_scores"`
	TopBreadths        []TopSectorItem          `json:"top_breadths"`
	TopRisingScores    []RisingSectorItem       `json:"top_rising_scores"`
	TopRisingBreadths  []RisingSectorItem       `json:"top_rising_breadths"`
	TopFallingScores   []FallingSectorItem      `json:"top_falling_scores"`
	TopFallingBreadths []FallingSectorItem      `json:"top_falling_breadths"`
}

// TopSectorsResponse is the top-10 leaderboard for both sources.
type TopSectorsResponse struct {
	TopScores   []TopSectorItem `json:"top_scores"`
	TopBreadths []TopSectorItem `json:"top_breadths"`
}

// RisingSectorsResponse is the intraday rising sectors for both sources.
type RisingSectorsResponse struct {
	Scores   []RisingSectorItem `json:"scores"`
	Breadths []RisingSectorItem `json:"breadths"`
}

// FallingSectorsResponse is the intraday falling sectors for both sources.
type FallingSectorsResponse struct {
	Scores   []FallingSectorItem `json:"scores"`
	Breadths []FallingSectorItem `json:"breadths"`
}

// ============================================================
// Sector Drift — rank trend for a single sector
// ============================================================

// SectorDriftPoint is one day's rank/rate for a sector.
type SectorDriftPoint struct {
	TradeDate    string  `json:"trade_date"`
	RankPos      *int    `json:"rank_pos"`       // rank from stk_sector_breadths
	RedRate      float64 `json:"red_rate"`       // red_rate from stk_sector_breadths
	ScoreRankPos *int    `json:"score_rank_pos"` // rank from stk_sector_scores
}

// SectorDriftResponse is the rank drift data for a sector.
type SectorDriftResponse struct {
	SectorName string             `json:"sector_name"`
	Days       int                `json:"days"`
	Points     []SectorDriftPoint `json:"points"`
}

// IntradayDriftPoint is one intraday snapshot of a sector's score rank.
type IntradayDriftPoint struct {
	SnapshotTime string `json:"snapshot_time"` // "HH:MM"
	RankPos      *int   `json:"rank_pos"`
	RankChange   int    `json:"rank_change"` // 该快照相对上一快照的排名变化（正数=上升）
}

// IntradayAbnormalStock is a capital-abnormal (资金异动) constituent stock of the
// sector on the drift-chart date, matched precisely via stock_sector_relation
// (rather than the loose sector_name stored in stk_capital_abnormal).
type IntradayAbnormalStock struct {
	Symbol      string   `json:"symbol"`
	Name        string   `json:"name"`
	VolRatio    float64  `json:"vol_ratio"`     // 日线爆量倍数
	SurgeCount  int      `json:"surge_count"`   // 分时脉冲次数
	MaxSurgeRet float64  `json:"max_surge_ret"` // 单分最大涨幅%
	SurgeTimes  []string `json:"surge_times"`   // 异动时刻 "HH:MM"
}

// IntradayDriftResponse is the intraday (morning → afternoon) rank drift for a sector.
type IntradayDriftResponse struct {
	SectorName     string                  `json:"sector_name"`
	TradeDate      string                  `json:"trade_date"`
	Points         []IntradayDriftPoint    `json:"points"`
	AbnormalStocks []IntradayAbnormalStock `json:"abnormal_stocks"`
}

// ============================================================
// 6. 暗线挖掘 — Hidden Trend Discovery (Climbing Sectors)
// ============================================================

// ClimbingSectorItem represents a sector steadily climbing the ranks.
type ClimbingSectorItem struct {
	SectorName    string  `json:"sector_name"`
	RankT2        int     `json:"rank_t2"`
	RankT1        int     `json:"rank_t1"`
	RankT0        int     `json:"rank_t0"`
	RankJump      int     `json:"rank_jump"`
	MoneyT0       float64 `json:"money_t0"`
	Source        string  `json:"source"`          // "sector_score" or "sector_breadth"
	High20dCount  int     `json:"high_20d_count"`  // 20日新高数量
	High60dCount  int     `json:"high_60d_count"`  // 60日新高数量
	High250dCount int     `json:"high_250d_count"` // 250日新高数量
	High20dPrev   int     `json:"high_20d_prev"`   // 上一交易日20日新高数量
	High60dPrev   int     `json:"high_60d_prev"`   // 上一交易日60日新高数量
	High250dPrev  int     `json:"high_250d_prev"`  // 上一交易日250日新高数量
}

// SectorListResponse is a simple list of sector names.
type SectorListResponse struct {
	Sectors []string `json:"sectors"`
}

// NewHighStock represents a single stock in the new-high detail.
type NewHighStock struct {
	Symbol    string  `json:"symbol"`
	StockName string  `json:"stock_name"`
	High20d   bool    `json:"high_20d"`
	High60d   bool    `json:"high_60d"`
	High250d  bool    `json:"high_250d"`
	Close     float64 `json:"close"`
}

// NewHighStocksResponse is the API response for new-high stocks of a sector.
type NewHighStocksResponse struct {
	SectorName string         `json:"sector_name"`
	TradeDate  string         `json:"trade_date"`
	Stocks     []NewHighStock `json:"stocks"`
}

// ============================================================
// Amount-Ratio Quantile Drift — 成交额占比分位数漂移
// ============================================================

// AmountRatioDriftPoint is one trading day of a sector's amount_ratio (成交额占
// 全市场比例, %) plus its trailing-window percentile ranks. Each percentile is the
// share of the trailing N trading days whose amount_ratio is at or below today's
// value (0-100). A value of 95 on Pct180 means today's capital share beats 95% of
// the past 180 days. Null when there is not yet enough history for the window.
type AmountRatioDriftPoint struct {
	TradeDate     string   `json:"trade_date"`
	AmountRatio   float64  `json:"amount_ratio"`    // 板块当日成交额 / 全市场成交额 (%)
	SectorAmount  float64  `json:"sector_amount"`   // 板块当日成交额 (元)
	MarketAmount  float64  `json:"market_amount"`   // 全市场当日成交额 (元，不含指数)
	PctChange     float64  `json:"pct_change"`      // 板块当日涨跌幅 (%，按成交额加权)
	CumReturn     float64  `json:"cum_return"`      // 板块累计收益指数 (基准100)
	PriceTrend10d float64  `json:"price_trend_10d"` // 近10日累计收益 (%，背离检测用的价格趋势)
	ArDelta10d    float64  `json:"ar_delta_10d"`    // 占比5日MA近10日变化 (百分点，背离检测用的量能趋势)
	Divergence    string   `json:"divergence"`      // "" | "top"(占比升价跌) | "bottom"(占比降价涨)
	Pct30         *float64 `json:"pct30"`           // 近30个交易日分位数 (0-100)
	Pct60         *float64 `json:"pct60"`           // 近60个交易日分位数 (0-100)
	Pct180        *float64 `json:"pct180"`          // 近180个交易日分位数 (0-100)
}

// SectorAmountRatioDrift is one sector's amount_ratio quantile drift series.
type SectorAmountRatioDrift struct {
	SectorName string                  `json:"sector_name"`
	Points     []AmountRatioDriftPoint `json:"points"`
}

// AmountRatioDriftResponse is the amount_ratio quantile drift for requested sectors.
type AmountRatioDriftResponse struct {
	TradeDate string                   `json:"trade_date"`
	Sectors   []SectorAmountRatioDrift `json:"sectors"`
}
