package dto

// RotationPoint is one sector's position in the (放量强度, 增量势能) phase plane
// on a single trading day.
type RotationPoint struct {
	TradeDate string  `json:"trade_date"`
	X         float64 `json:"x"`          // 放量强度 = EMA(share,5)/EMA(share,20) - 1
	Y         float64 `json:"y"`          // 增量势能 = X - EMA(X,5)
	Share     float64 `json:"share"`      // 当日成交额占比（%）
	PctChange float64 `json:"pct_change"` // 当日涨跌幅（%，成交额加权）
	Amount    float64 `json:"amount"`     // 当日板块成交额（元）
}

// RotationSector is one sector's phase-plane trail over the display window.
type RotationSector struct {
	SectorName string          `json:"sector_name"`
	Points     []RotationPoint `json:"points"`
}

// RelativeRotationResponse is the payload for the 相对轮动 radar.
type RelativeRotationResponse struct {
	TradeDate string           `json:"trade_date"`
	Dates     []string         `json:"dates"` // display-window trading days (ascending)
	Sectors   []RotationSector `json:"sectors"`
}

// RotationSectorOption is one selectable sector in the manual picker.
type RotationSectorOption struct {
	Name       string `json:"name"`
	StockCount int    `json:"stock_count"`
}
