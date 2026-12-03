package handler

import "trading-review-system/backend/internal/service"

type Handlers struct {
	Trade             *TradeHandler
	Order             *OrderHandler
	Tag               *TagHandler
	Review            *ReviewHandler
	Dashboard         *DashboardHandler
	Analysis          *AnalysisHandler
	DailyReview       *DailyReviewHandler
	MarketBreadth     *MarketBreadthHandler
	Abnormal          *AbnormalHandler
	FundFlow          *FundFlowHandler
	StockPool         *StockPoolHandler
	MarketAttack      *MarketAttackHandler
	MarketEarning     *MarketEarningHandler
	StrategyPerf      *StrategyPerformanceHandler
	ScoreAnalysis     *StrategyScoreAnalysisHandler
	TradeChecklist    *TradeChecklistHandler
	ChipMonitor       *ChipMonitorHandler
	ResearchSql       *ResearchSqlHandler
	SectorSentiment   *SectorSentimentHandler
	MarketTemperature *MarketTemperatureHandler
	Etf               *EtfHandler
	Rag               *RagHandler
	RelativeRotation  *RelativeRotationHandler
}

func NewHandlers(services *service.Services) *Handlers {
	return &Handlers{
		Trade:             NewTradeHandler(services.Trade),
		Order:             NewOrderHandler(services.Order),
		Tag:               NewTagHandler(services.Tag),
		Review:            NewReviewHandler(services.Trade),
		Dashboard:         NewDashboardHandler(services.Dashboard),
		Analysis:          NewAnalysisHandler(services.Analysis),
		DailyReview:       NewDailyReviewHandler(services.DailyReview),
		MarketBreadth:     NewMarketBreadthHandler(services.MarketBreadth),
		Abnormal:          NewAbnormalHandler(services.Abnormal),
		FundFlow:          NewFundFlowHandler(services.FundFlow),
		StockPool:         NewStockPoolHandler(services.StockPool),
		MarketAttack:      NewMarketAttackHandler(services.MarketAttack),
		MarketEarning:     NewMarketEarningHandler(services.MarketEarning),
		StrategyPerf:      NewStrategyPerformanceHandler(services.StrategyPerf),
		ScoreAnalysis:     NewStrategyScoreAnalysisHandler(services.ScoreAnalysis),
		TradeChecklist:    NewTradeChecklistHandler(services.TradeChecklist),
		ChipMonitor:       NewChipMonitorHandler(services.ChipMonitor),
		ResearchSql:       NewResearchSqlHandler(services.ResearchSql),
		SectorSentiment:   NewSectorSentimentHandler(services.SectorSentiment),
		MarketTemperature: NewMarketTemperatureHandler(services.MarketTemperature),
		Etf:               NewEtfHandler(services.Etf),
		Rag:               NewRagHandler(services.Rag),
		RelativeRotation:  NewRelativeRotationHandler(services.RelativeRotation),
	}
}
