package service

import (
	"fmt"
	"log"
	"math"
	"sort"
	"strings"
	"trading-review-system/backend/internal/dto"
	"trading-review-system/backend/internal/repository"
)

type MarketAttackService struct {
	repo      *repository.MarketAttackRepository
	blacklist []string
}

func NewMarketAttackService(repo *repository.MarketAttackRepository, blacklist []string) *MarketAttackService {
	return &MarketAttackService{
		repo:      repo,
		blacklist: blacklist,
	}
}

func (s *MarketAttackService) shouldFilter(name string) bool {
	for _, kw := range s.blacklist {
		if strings.Contains(name, kw) {
			return true
		}
	}
	return false
}

func (s *MarketAttackService) GetTopAttacks(date string) (*dto.MarketAttackTopResponse, error) {
	if date == "" {
		var err error
		date, err = s.repo.GetLatestTradeDate()
		if err != nil {
			return nil, err
		}
	}

	logs, err := s.repo.GetAttackLogs(date)
	if err != nil {
		return nil, err
	}

	// Aggregate by sector
	sectorMap := make(map[string]*dto.MarketAttackTopItem)
	type stockInfo struct {
		name   string
		pct    float64
		amount float64
	}
	leaderMap := make(map[string]stockInfo)
	// 每个板块的异动股票集合（去重），用于选出异动股票最多的板块
	sectorSymbols := make(map[string]map[string]struct{})

	for _, log := range logs {
		if s.shouldFilter(log.SectorName) {
			continue
		}
		if sectorSymbols[log.SectorName] == nil {
			sectorSymbols[log.SectorName] = make(map[string]struct{})
		}
		sectorSymbols[log.SectorName][log.Symbol] = struct{}{}
		item, ok := sectorMap[log.SectorName]
		if !ok {
			item = &dto.MarketAttackTopItem{
				SectorName:     log.SectorName,
				NewStockCount:  log.SectorNewCount,
				NewTotalAmount: log.SectorNewAmount,
			}
			sectorMap[log.SectorName] = item
		}

		// Count action types, amounts and limits
		if log.ActionType == "进攻" {
			item.AttackCount++
			item.AttackAmount += log.AmountToday
		} else if log.ActionType == "撤退" {
			item.RetreatCount++
			item.RetreatAmount += log.AmountToday
		}
		if log.PctChg > 9.5 {
			item.LimitUpCount++
		} else if log.PctChg < -9.5 {
			item.LimitDownCount++
		}

		// Update leader (stock with max amount today)
		if curr, ok := leaderMap[log.SectorName]; !ok || log.AmountToday > curr.amount {
			leaderMap[log.SectorName] = stockInfo{name: log.Name, pct: log.PctChg, amount: log.AmountToday}
		}
	}

	var topList []dto.MarketAttackTopItem
	totalNewStocksSet := make(map[string]bool)
	var maxAmount float64
	var topSector string
	var maxStocks int

	for name, item := range sectorMap {
		leader := leaderMap[name]
		item.LeaderStock = leader.name
		item.LeaderPct = leader.pct
		item.LeaderIsLimitUp = leader.pct > 9.5

		// Calculate Scores based on refactored formulas
		// attack_score = 进攻票数量 * 3 + 进攻类成交额 * 0.3 + 龙头涨幅 * 2 + 涨停数量 * 5
		item.AttackScore = float64(item.AttackCount)*3 + item.AttackAmount*0.3 + item.LeaderPct*2 + float64(item.LimitUpCount)*5
		// retreat_score = 撤退票数量 * 3 + 撤退类成交额 * 0.3 + 跌停数量 * 5
		item.RetreatScore = float64(item.RetreatCount)*3 + item.RetreatAmount*0.3 + float64(item.LimitDownCount)*5
		item.NetScore = item.AttackScore - item.RetreatScore

		if item.NewStockCount > 0 {
			item.AttackRatio = float64(item.AttackCount) / float64(item.NewStockCount)
		}

		// Trend Identification Logic
		if item.NetScore < -10 || (item.RetreatCount > item.AttackCount && item.NetScore < 0) {
			item.Trend = "退潮"
		} else if item.NetScore > 100 || item.LimitUpCount >= 3 {
			item.Trend = "高潮"
		} else if item.AttackCount > 0 && item.RetreatCount > 0 && math.Abs(item.NetScore) < 30 {
			item.Trend = "分歧"
		} else if item.AttackRatio > 0.6 && item.NetScore > 30 {
			item.Trend = "主升"
		} else {
			item.Trend = "启动"
		}

		topList = append(topList, *item)

		if item.NewTotalAmount > maxAmount {
			maxAmount = item.NewTotalAmount
		}
		if cnt := len(sectorSymbols[name]); cnt > maxStocks {
			maxStocks = cnt
			topSector = name
		}
	}

	// Count unique stocks across all sectors
	limitUpStocksMap := make(map[string]string) // name -> symbol
	for _, log := range logs {
		totalNewStocksSet[log.Symbol] = true
		if log.PctChg > 9.5 {
			limitUpStocksMap[log.Name] = log.Symbol
		}
	}

	// Prepare LeaderHierarchy (Mocking levels for now, but identifying limit ups)
	leaderHierarchy := []dto.LeaderHierarchyItem{}
	if len(limitUpStocksMap) > 0 {
		stocks := []string{}
		for name := range limitUpStocksMap {
			stocks = append(stocks, name)
		}
		// Sort stocks by name for consistency
		sort.Strings(stocks)
		leaderHierarchy = append(leaderHierarchy, dto.LeaderHierarchyItem{
			Level:  1,
			Stocks: stocks,
		})
	}

	// Sort all by NetScore DESC
	sort.Slice(topList, func(i, j int) bool {
		return topList[i].NetScore > topList[j].NetScore
	})

	var attackList []dto.MarketAttackTopItem
	var retreatList []dto.MarketAttackTopItem

	for _, item := range topList {
		if item.NetScore > 0 {
			attackList = append(attackList, item)
		} else if item.NetScore < 0 {
			retreatList = append(retreatList, item)
		}
	}

	// Sort retreatList by NetScore ASC (most negative first)
	sort.Slice(retreatList, func(i, j int) bool {
		return retreatList[i].NetScore < retreatList[j].NetScore
	})

	// Limit each to 20
	if len(attackList) > 20 {
		attackList = attackList[:20]
	}
	if len(retreatList) > 20 {
		retreatList = retreatList[:20]
	}

	summary := dto.MarketAttackSummary{
		TotalNewStocks:    len(totalNewStocksSet),
		TopAttackSector:   topSector,
		MaxAttackAmount:   maxAmount,
		ActiveSectorCount: len(sectorMap),
	}

	return &dto.MarketAttackTopResponse{
		Summary:         summary,
		AttackList:      attackList,
		RetreatList:     retreatList,
		LeaderHierarchy: leaderHierarchy,
	}, nil
}

func (s *MarketAttackService) GetSectorDetail(date, sectorName string) (*dto.SectorAttackDetail, error) {
	if date == "" {
		var err error
		date, err = s.repo.GetLatestTradeDate()
		if err != nil {
			return nil, err
		}
	}

	logs, err := s.repo.GetSectorStocks(date, sectorName)
	if err != nil {
		return nil, err
	}

	// Turnover amounts are sourced from quant_db.stk_daily_kline; the log table's
	// amount_today/amount_yesterday columns are unreliable (tiny placeholder values).
	amountMap, err := s.repo.GetSectorStockAmounts(date, sectorName)
	if err != nil {
		log.Printf("[market-attack] GetSectorStockAmounts error: %v", err)
		amountMap = make(map[string]repository.KlineAmountRow)
	}

	var stocks []dto.AttackStockDetail
	var leaderIndex int = -1
	var maxPctChg float64 = -999.0

	for i, log := range logs {
		amountToday := log.AmountToday
		amountYesterday := log.AmountYesterday
		if amt, ok := amountMap[log.Symbol]; ok {
			amountToday = amt.AmountToday
			amountYesterday = amt.AmountYesterday
		}

		stocks = append(stocks, dto.AttackStockDetail{
			Symbol:          log.Symbol,
			Name:            log.Name,
			AmountYesterday: amountYesterday,
			AmountToday:     amountToday,
			AmountDiff:      amountToday - amountYesterday,
			PctChg:          log.PctChg,
			ClosePos:        log.ClosePos,
			ActionType:      log.ActionType,
			IsLeader:        false,
		})

		if log.PctChg > maxPctChg {
			maxPctChg = log.PctChg
			leaderIndex = i
		}
	}

	if leaderIndex != -1 && len(stocks) > 0 {
		stocks[leaderIndex].IsLeader = true
	}

	// Sort stocks by AmountToday DESC
	sort.Slice(stocks, func(i, j int) bool {
		return stocks[i].AmountToday > stocks[j].AmountToday
	})

	return &dto.SectorAttackDetail{
		SectorName: sectorName,
		Stocks:     stocks,
	}, nil
}

// GetAllAnomalyStocks returns every volume-anomaly stock for a date, deduped by
// symbol (matching the summary's total_new_stocks count) and enriched with
// kline-sourced turnover (the log amount columns are not reliable).
func (s *MarketAttackService) GetAllAnomalyStocks(date string) (*dto.AllAnomalyStocksResponse, error) {
	if date == "" {
		var err error
		date, err = s.repo.GetLatestTradeDate()
		if err != nil {
			return nil, err
		}
	}

	logs, err := s.repo.GetAttackLogs(date)
	if err != nil {
		return nil, err
	}

	amountMap, err := s.repo.GetAllStockAmounts(date)
	if err != nil {
		log.Printf("[market-attack] GetAllStockAmounts error: %v", err)
		amountMap = make(map[string]repository.KlineAmountRow)
	}

	type agg struct {
		detail  dto.AllAnomalyStockDetail
		sectors map[string]bool
	}
	bySym := make(map[string]*agg)
	var order []string
	for _, log := range logs {
		a, ok := bySym[log.Symbol]
		if !ok {
			amountToday, amountYesterday := log.AmountToday, log.AmountYesterday
			if amt, ok := amountMap[log.Symbol]; ok {
				amountToday, amountYesterday = amt.AmountToday, amt.AmountYesterday
			}
			a = &agg{
				detail: dto.AllAnomalyStockDetail{
					Symbol:          log.Symbol,
					Name:            log.Name,
					AmountYesterday: amountYesterday,
					AmountToday:     amountToday,
					AmountDiff:      amountToday - amountYesterday,
					PctChg:          log.PctChg,
					ClosePos:        log.ClosePos,
					ActionType:      log.ActionType,
				},
				sectors: map[string]bool{log.SectorName: true},
			}
			bySym[log.Symbol] = a
			order = append(order, log.Symbol)
		} else {
			a.sectors[log.SectorName] = true
		}
	}

	stocks := make([]dto.AllAnomalyStockDetail, 0, len(order))
	for _, sym := range order {
		a := bySym[sym]
		names := make([]string, 0, len(a.sectors))
		for name := range a.sectors {
			names = append(names, name)
		}
		sort.Strings(names)
		a.detail.SectorName = strings.Join(names, "、")
		stocks = append(stocks, a.detail)
	}
	sort.Slice(stocks, func(i, j int) bool {
		return stocks[i].AmountToday > stocks[j].AmountToday
	})

	return &dto.AllAnomalyStocksResponse{TradeDate: date, Total: len(stocks), Stocks: stocks}, nil
}

func (s *MarketAttackService) GetSectorTrend(sectorName string) (*dto.MarketAttackTrendResponse, error) {
	logs, err := s.repo.GetHistoricalSectorStats(sectorName, 20)
	if err != nil {
		return nil, err
	}

	var trend []dto.AttackTrendItem
	// Logs are already DESC by date from repo
	for i := len(logs) - 1; i >= 0; i-- {
		log := logs[i]
		score := float64(log.SectorNewCount)*40 + log.SectorNewAmount*0.6
		trend = append(trend, dto.AttackTrendItem{
			TradeDate:   log.TradeDate.Format("2006-01-02"),
			AttackScore: score,
		})
	}

	return &dto.MarketAttackTrendResponse{
		SectorName: sectorName,
		Trend:      trend,
	}, nil
}

// GetTopVolume returns the top 50 stocks by trading amount.
func (s *MarketAttackService) GetTopVolume(tradeDate string) (*dto.TopVolumeResponse, error) {
	rows, err := s.repo.GetTopVolumeStocks(tradeDate, 50)
	if err != nil {
		return nil, fmt.Errorf("成交量排名查询失败: %w", err)
	}

	// Count top-50 appearances over the last 30 trading days
	appearanceMap, err := s.repo.GetTopVolumeAppearances(tradeDate)
	if err != nil {
		log.Printf("[market-attack] GetTopVolumeAppearances error: %v", err)
		appearanceMap = make(map[string]int)
	}

	// Collect symbols for batch sector lookup
	symbols := make([]string, len(rows))
	for i, row := range rows {
		symbols[i] = row.Symbol
	}

	// Batch-fetch sector relations and build per-symbol map.
	// Sector names are prefixed: "概念-XXX" or "行业-XXX".
	type sectorGroups struct {
		concept       string
		industry      string
		allConcepts   []string // all concepts for counting
		allIndustries []string // all industries for counting
	}
	sectorMap := make(map[string]*sectorGroups)
	conceptSet := make(map[string]bool)  // dedup concepts per stock
	industrySet := make(map[string]bool) // dedup industries per stock
	if srels, err := s.repo.GetSectorRelations(symbols); err == nil {
		for _, sr := range srels {
			name := sr.SectorName
			// Check blacklist against the name after stripping prefix
			checkName := name
			isConcept := strings.HasPrefix(name, "概念-")
			isIndustry := strings.HasPrefix(name, "行业-")
			if isConcept {
				checkName = strings.TrimPrefix(name, "概念-")
			} else if isIndustry {
				checkName = strings.TrimPrefix(name, "行业-")
			}
			blacklisted := false
			for _, kw := range s.blacklist {
				if strings.Contains(checkName, kw) {
					blacklisted = true
					break
				}
			}
			if blacklisted {
				continue
			}
			if sectorMap[sr.Symbol] == nil {
				sectorMap[sr.Symbol] = &sectorGroups{}
			}
			sg := sectorMap[sr.Symbol]
			if isIndustry {
				if sg.industry == "" {
					sg.industry = checkName
				}
				key := sr.Symbol + "|" + checkName
				if !industrySet[key] {
					industrySet[key] = true
					sg.allIndustries = append(sg.allIndustries, checkName)
				}
			} else if isConcept {
				if sg.concept == "" {
					sg.concept = checkName
				}
				key := sr.Symbol + "|" + checkName
				if !conceptSet[key] {
					conceptSet[key] = true
					sg.allConcepts = append(sg.allConcepts, checkName)
				}
			}
		}
	}

	// Compute concept + industry rankings first (so we can pick the best per stock)
	conceptCount := make(map[string]int)
	industryCount := make(map[string]int)
	for _, sg := range sectorMap {
		for _, c := range sg.allConcepts {
			conceptCount[c]++
		}
		for _, ind := range sg.allIndustries {
			industryCount[ind]++
		}
	}

	stocks := make([]dto.TopVolumeStock, len(rows))
	for i, row := range rows {
		sg := sectorMap[row.Symbol]
		sectorStr := ""
		if sg != nil {
			// Pick the highest-ranked concept for this stock
			bestConcept := ""
			bestCount := -1
			for _, c := range sg.allConcepts {
				if conceptCount[c] > bestCount {
					bestCount = conceptCount[c]
					bestConcept = c
				}
			}
			parts := []string{}
			if bestConcept != "" {
				parts = append(parts, bestConcept)
			}
			if sg.industry != "" {
				parts = append(parts, sg.industry)
			}
			sectorStr = strings.Join(parts, " / ")
		}
		concepts := []string{}
		if sg != nil {
			concepts = sg.allConcepts
		}
		stocks[i] = dto.TopVolumeStock{
			Symbol:       row.Symbol,
			StockName:    row.StockName,
			SectorName:   sectorStr,
			Concepts:     concepts,
			Close:        row.Close,
			Volume:       row.Volume,
			Amount:       row.Amount,
			TurnoverRate: row.TurnoverRate,
			PctChange:    row.PctChange,
			Count30d:     appearanceMap[row.Symbol],
		}
	}

	// Build top N concepts for the response
	type kv struct {
		k string
		v int
	}
	buildTopN := func(counts map[string]int, n int) []dto.TopConceptItem {
		sorted := make([]kv, 0, len(counts))
		for k, v := range counts {
			sorted = append(sorted, kv{k, v})
		}
		sort.Slice(sorted, func(i, j int) bool { return sorted[i].v > sorted[j].v })
		if len(sorted) < n {
			n = len(sorted)
		}
		items := make([]dto.TopConceptItem, n)
		for i := 0; i < n; i++ {
			items[i] = dto.TopConceptItem{Name: sorted[i].k, Count: sorted[i].v}
		}
		return items
	}
	topConcepts := buildTopN(conceptCount, 10)
	topIndustries := buildTopN(industryCount, 10)

	return &dto.TopVolumeResponse{
		TradeDate:     tradeDate,
		Stocks:        stocks,
		TopConcepts:   topConcepts,
		TopIndustries: topIndustries,
	}, nil
}

// GetLimitSummary returns top sectors by limit-up, broken-limit, and limit-down.
func (s *MarketAttackService) GetLimitSummary(tradeDate string) (*dto.LimitSummaryResponse, error) {
	if tradeDate == "" {
		latest, _ := s.repo.GetLatestTradeDate()
		tradeDate = latest
	}
	limitUp, broken, limitDown, err := s.repo.GetLimitSummary(tradeDate)
	if err != nil {
		return nil, fmt.Errorf("涨跌停汇总查询失败: %w", err)
	}

	toDTO := func(rows []repository.SectorCount) []dto.LimitSectorItem {
		var items []dto.LimitSectorItem
		for _, r := range rows {
			if s.shouldFilter(r.SectorName) {
				continue
			}
			items = append(items, dto.LimitSectorItem{SectorName: r.SectorName, Count: r.Count})
		}
		return items
	}
	return &dto.LimitSummaryResponse{
		TradeDate:   tradeDate,
		LimitUp:     toDTO(limitUp),
		BrokenLimit: toDTO(broken),
		LimitDown:   toDTO(limitDown),
	}, nil
}

// GetSectorVolumeRanking returns all sectors with today's AR above the
// expansion threshold (AR = 当日成交额 ÷ 前20交易日成交额均值，不含当日).
func (s *MarketAttackService) GetSectorVolumeRanking(tradeDate string) (*dto.SectorVolumeResponse, error) {
	if tradeDate == "" {
		latest, _ := s.repo.GetLatestTradeDate()
		tradeDate = latest
	}
	rows, err := s.repo.GetSectorVolumeRanking(tradeDate, 200)
	if err != nil {
		return nil, fmt.Errorf("板块放量查询失败: %w", err)
	}

	sectors := make([]dto.SectorVolumeItem, 0, len(rows))
	for _, r := range rows {
		if s.shouldFilter(r.SectorName) {
			continue
		}
		sectors = append(sectors, dto.SectorVolumeItem{
			SectorName:    r.SectorName,
			AmountToday:   r.AmountToday,
			AmountMA20:    r.AmountMA20,
			AR:            r.AR,
			StockCount:    r.StockCount,
			IsFirstBlowup: r.IsFirstBlowup == 1,
		})
	}
	return &dto.SectorVolumeResponse{TradeDate: tradeDate, Sectors: sectors}, nil
}

// GetLimitStocks returns individual stocks for a sector's limit event type.
// When sectorName is empty, it returns all stocks of that event type.
func (s *MarketAttackService) GetLimitStocks(tradeDate, sectorName, eventType string) (*dto.LimitStocksResponse, error) {
	if tradeDate == "" {
		latest, _ := s.repo.GetLatestTradeDate()
		tradeDate = latest
	}
	var rows []repository.LimitStockRow
	var err error
	if sectorName == "" {
		rows, err = s.repo.GetLimitStocksAll(tradeDate, eventType)
	} else {
		rows, err = s.repo.GetLimitStocksBySector(tradeDate, sectorName, eventType)
	}
	if err != nil {
		return nil, fmt.Errorf("涨跌停股票明细查询失败: %w", err)
	}
	stocks := make([]dto.LimitStockItem, 0, len(rows))
	for _, r := range rows {
		if s.shouldFilter(r.StockName) {
			continue
		}
		stocks = append(stocks, dto.LimitStockItem{
			Symbol:    r.Symbol,
			StockName: r.StockName,
			Close:     r.Close,
			PctChg:    r.PctChg,
			EventType: r.EventType,
		})
	}
	return &dto.LimitStocksResponse{
		TradeDate:  tradeDate,
		SectorName: sectorName,
		EventType:  eventType,
		Stocks:     stocks,
	}, nil
}

// GetLimitBoardStocks returns today's limit-up stocks with their consecutive
// board counts, for the 最高连板 drill-down.
func (s *MarketAttackService) GetLimitBoardStocks(tradeDate string) (*dto.LimitStocksResponse, error) {
	if tradeDate == "" {
		latest, _ := s.repo.GetLatestTradeDate()
		tradeDate = latest
	}
	rows, err := s.repo.GetLimitBoardStocks(tradeDate)
	if err != nil {
		return nil, fmt.Errorf("连板股票查询失败: %w", err)
	}
	stocks := make([]dto.LimitStockItem, 0, len(rows))
	for _, r := range rows {
		if s.shouldFilter(r.StockName) {
			continue
		}
		stocks = append(stocks, dto.LimitStockItem{
			Symbol:     r.Symbol,
			StockName:  r.StockName,
			Close:      r.Close,
			PctChg:     r.PctChg,
			EventType:  "limit_up",
			BoardCount: r.BoardCount,
		})
	}
	return &dto.LimitStocksResponse{
		TradeDate: tradeDate,
		EventType: "board",
		Stocks:    stocks,
	}, nil
}
