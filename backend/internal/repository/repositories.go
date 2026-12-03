package repository

import "gorm.io/gorm"

type Repositories struct {
	Trade             *TradeRepository
	Order             *OrderRepository
	Tag               *TagRepository
	Review            *ReviewRepository
	EntryDecision     *EntryDecisionRepository
	ExitPlan          *ExitPlanRepository
	DailyReview       *DailyReviewRepository
	MarketBreadth     *MarketBreadthRepository
	Abnormal          *AbnormalRepository
	FundFlow          *FundFlowRepository
	StockPool         *StockPoolRepository
	MarketAttack      *MarketAttackRepository
	MarketEarning     *MarketEarningRepository
	StrategyPerf      *StrategyPerformanceRepository
	ScoreAnalysis     *StrategyScoreAnalysisRepository
	Kline             *KlineRepository
	TradeChecklist    *TradeChecklistRepository
	ChipMonitor       *ChipMonitorRepository
	ResearchSql       *ResearchSqlRepository
	SectorSentiment   *SectorSentimentRepository
	MarketTemperature *MarketTemperatureRepository
	Etf               *EtfRepository
	RelativeRotation  *RelativeRotationRepository
}

func NewRepositories(db *gorm.DB, quantDb *gorm.DB) *Repositories {
	return &Repositories{
		Trade:             NewTradeRepository(db),
		Order:             NewOrderRepository(db),
		Tag:               NewTagRepository(db),
		Review:            NewReviewRepository(db),
		EntryDecision:     NewEntryDecisionRepository(db),
		ExitPlan:          NewExitPlanRepository(db),
		DailyReview:       NewDailyReviewRepository(db),
		MarketBreadth:     NewMarketBreadthRepository(db, quantDb),
		Abnormal:          NewAbnormalRepository(quantDb),
		FundFlow:          NewFundFlowRepository(quantDb),
		StockPool:         NewStockPoolRepository(db),
		MarketAttack:      NewMarketAttackRepository(quantDb),
		MarketEarning:     NewMarketEarningRepository(quantDb),
		StrategyPerf:      NewStrategyPerformanceRepository(db, db),
		ScoreAnalysis:     NewStrategyScoreAnalysisRepository(db),
		Kline:             NewKlineRepository(quantDb),
		TradeChecklist:    NewTradeChecklistRepository(db),
		ChipMonitor:       NewChipMonitorRepository(quantDb),
		ResearchSql:       NewResearchSqlRepository(db, quantDb),
		SectorSentiment:   NewSectorSentimentRepository(db, quantDb),
		MarketTemperature: NewMarketTemperatureRepository(quantDb),
		Etf:               NewEtfRepository(quantDb),
		RelativeRotation:  NewRelativeRotationRepository(quantDb),
	}
}
