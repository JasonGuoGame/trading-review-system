package service

import (
	"encoding/json"
	"fmt"
	"log"
	"sort"
	"strings"
	"sync"

	"trading-review-system/backend/internal/dto"
	"trading-review-system/backend/internal/repository"
)

type SectorSentimentService struct {
	repo      *repository.SectorSentimentRepository
	rr        *repository.RelativeRotationRepository
	blacklist []string
}

func NewSectorSentimentService(repo *repository.SectorSentimentRepository, rr *repository.RelativeRotationRepository, blacklist []string) *SectorSentimentService {
	return &SectorSentimentService{repo: repo, rr: rr, blacklist: blacklist}
}

// shouldFilter reports whether a sector name contains any blacklisted keyword.
func (s *SectorSentimentService) shouldFilter(name string) bool {
	for _, kw := range s.blacklist {
		if strings.Contains(name, kw) {
			return true
		}
	}
	return false
}

// GetLatestTradeDate returns the most recent trade_date.
func (s *SectorSentimentService) GetLatestTradeDate() (string, error) {
	return s.repo.GetLatestTradeDate()
}

// ============================================================
// 1. 连强信号
// ============================================================

func (s *SectorSentimentService) GetConsistentStrength(tradeDate string) ([]dto.ConsistentStrengthItem, error) {
	// Normalize tradeDate to YYYY-MM-DD. The MySQL driver may return
	// full timestamps (e.g. "2026-07-07T00:00:00+08:00") which break
	// date comparisons in SQL WHERE clauses.
	if len(tradeDate) > 10 {
		tradeDate = tradeDate[:10]
	}
	// The three independent heavy reads — today's list, yesterday's list (for
	// IsNew), and the 30-day leader counts — run concurrently.
	var (
		rows           []repository.ConsistentStrengthRow
		rowsErr        error
		yesterdaySet   = make(map[string]bool)
		prevDate       string
		leaderCountMap map[string]int
		wg             sync.WaitGroup
	)

	wg.Add(3)
	go func() {
		defer wg.Done()
		rows, rowsErr = s.repo.GetConsistentStrength(tradeDate)
	}()
	go func() {
		defer wg.Done()
		p, err := s.repo.GetPreviousTradeDate(tradeDate)
		if err != nil {
			log.Printf("[sector-sentiment] GetPreviousTradeDate error for %q: %v — IsNew will be false for all sectors", tradeDate, err)
			return
		}
		prevDate = p
		if p == "" {
			log.Printf("[sector-sentiment] no previous trade date found before %q — IsNew will be false for all sectors", tradeDate)
			return
		}
		prevRows, err := s.repo.GetConsistentStrength(p)
		if err != nil {
			log.Printf("[sector-sentiment] GetConsistentStrength error for prev date %q: %v — IsNew will be false for all sectors", p, err)
			return
		}
		log.Printf("[sector-sentiment] comparing today (%s) vs yesterday (%s, %d sectors)", tradeDate, p, len(prevRows))
		for _, r := range prevRows {
			yesterdaySet[r.SectorName] = true
		}
	}()
	go func() {
		defer wg.Done()
		leaderCountMap, _ = s.repo.GetLeaderCountMap(tradeDate)
	}()
	wg.Wait()

	if rowsErr != nil {
		return nil, fmt.Errorf("连强信号查询失败: %w", rowsErr)
	}

	// Collect sector names (split by source) for the batch lookups.
	sectorNames := make([]string, len(rows))
	scoreSectors := make([]string, 0, len(rows))
	breadthSectors := make([]string, 0, len(rows))
	for i, row := range rows {
		sectorNames[i] = row.SectorName
		if row.Source == "sector_score" {
			scoreSectors = append(scoreSectors, row.SectorName)
		} else {
			breadthSectors = append(breadthSectors, row.SectorName)
		}
	}

	// Fetch previous day's high counts for trend arrows.
	prevHighMap := make(map[string]repository.PrevHighCount) // key: "sectorName|source"
	if prevDate != "" {
		prevRows, _ := s.repo.GetPrevHighCounts(prevDate, sectorNames)
		for _, p := range prevRows {
			prevHighMap[p.SectorName+"|"+p.Source] = p
		}
	}

	// Fetch the last 5 ranks for all sectors in two batch queries (one per source).
	rankMap, rankErr := s.repo.GetSectorsRecentRanks(scoreSectors, breadthSectors, tradeDate)
	if rankErr != nil {
		log.Printf("[sector-sentiment] GetSectorsRecentRanks: %v", rankErr)
	}

	items := make([]dto.ConsistentStrengthItem, len(rows))
	for i, row := range rows {
		ranks := rankMap[row.SectorName+"|"+row.Source]
		if ranks == nil {
			ranks = make([]*int, 0)
		}
		prevKey := row.SectorName + "|" + row.Source
		prevHigh := prevHighMap[prevKey]
		items[i] = dto.ConsistentStrengthItem{
			SectorName:     row.SectorName,
			StrongDays:     row.StrongDays,
			RecentRanks:    ranks,
			Source:         row.Source,
			IsNew:          !yesterdaySet[row.SectorName],
			High20dCount:   row.High20dCount,
			High60dCount:   row.High60dCount,
			High250dCount:  row.High250dCount,
			High20dPrev:    prevHigh.High20dCount,
			High60dPrev:    prevHigh.High60dCount,
			High250dPrev:   prevHigh.High250dCount,
			LeaderCount30d: leaderCountMap[row.SectorName+"|"+row.Source],
		}
		// Diagnostic: log each sector's IsNew value to trace issues
		log.Printf("[sector-sentiment] sector=%q source=%s strong_days=%d is_new=%v in_yesterday_set=%v",
			row.SectorName, row.Source, row.StrongDays, items[i].IsNew, yesterdaySet[row.SectorName])
	}
	return items, nil
}

// ============================================================
// 2. 新面孔信号
// ============================================================

func (s *SectorSentimentService) GetNewFaces(tradeDate string) ([]dto.NewFaceItem, error) {
	rows, err := s.repo.GetNewFaces(tradeDate)
	if err != nil {
		return nil, fmt.Errorf("新面孔信号查询失败: %w", err)
	}

	items := make([]dto.NewFaceItem, len(rows))
	for i, row := range rows {
		items[i] = dto.NewFaceItem{
			SectorName:    row.SectorName,
			TodayRank:     row.TodayRank,
			YesterdayRank: row.YesterdayRank,
			RankJump:      row.RankJump,
			Source:        row.Source,
		}
	}
	return items, nil
}

// ============================================================
// 3. 冰点回升信号
// ============================================================

func (s *SectorSentimentService) GetIceRecovery(tradeDate string) ([]dto.IceRecoveryItem, error) {
	rows, err := s.repo.GetIceRecovery(tradeDate)
	if err != nil {
		return nil, fmt.Errorf("冰点回升信号查询失败: %w", err)
	}

	// Fetch the previous 5 days' red_rate for all ice-recovery sectors in a single
	// batch query instead of one query per sector (the old N+1 pattern).
	sectorNames := make([]string, len(rows))
	for i, row := range rows {
		sectorNames[i] = row.SectorName
	}
	prevRatesMap, err := s.repo.GetIceRecoveryPrev5dRates(sectorNames, tradeDate)
	if err != nil {
		log.Printf("[sector-sentiment] GetIceRecoveryPrev5dRates: %v", err)
		prevRatesMap = make(map[string][]float64)
	}

	items := make([]dto.IceRecoveryItem, len(rows))
	for i, row := range rows {
		prevRates := prevRatesMap[row.SectorName]
		if prevRates == nil {
			prevRates = make([]float64, 0)
		}
		items[i] = dto.IceRecoveryItem{
			SectorName:  row.SectorName,
			RedRate:     row.RedRate,
			Prev5dMax:   row.Prev5dMax,
			Prev5dRates: prevRates,
		}
	}
	return items, nil
}

// ============================================================
// 4. 背离信号
// ============================================================

func (s *SectorSentimentService) GetDivergence(tradeDate string) (*dto.DivergenceResponse, error) {
	// The two repository calls are independent — run them concurrently so the
	// median lookup doesn't add serial latency.
	var (
		rows     []repository.DivergenceRow
		trendErr error
		medRate  float64
		medErr   error
	)
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		rows, trendErr = s.repo.GetDivergenceTrend(tradeDate)
	}()
	go func() {
		defer wg.Done()
		medRate, medErr = s.repo.GetIndustryMedianRate(tradeDate)
	}()
	wg.Wait()

	if trendErr != nil {
		return nil, fmt.Errorf("背离信号查询失败: %w", trendErr)
	}
	if medErr != nil {
		log.Printf("[sector-sentiment] GetIndustryMedianRate error: %v", medErr)
		medRate = 0
	}

	trend := make([]dto.DivergenceTrendPoint, len(rows))
	for i, row := range rows {
		var heatPct float64
		if row.TotalSectors > 0 {
			heatPct = float64(row.HotSectorsCount) / float64(row.TotalSectors) * 100
		}
		trend[i] = dto.DivergenceTrendPoint{
			TradeDate:       row.TradeDate,
			BroadAvgRate:    row.BroadAvgRate,
			IndustryAvgRate: row.IndustryAvgRate,
			IndustryMedRate: medRate,
			HotSectorsCount: row.HotSectorsCount,
			TotalSectors:    row.TotalSectors,
			MarketHeatPct:   heatPct,
		}
	}

	var latest *dto.DivergenceTrendPoint
	if len(trend) > 0 {
		latest = &trend[len(trend)-1]
	}

	warning := s.determineDivergenceWarning(trend)

	return &dto.DivergenceResponse{
		Trend:        trend,
		LatestStatus: latest,
		Warning:      warning,
	}, nil
}

func (s *SectorSentimentService) determineDivergenceWarning(trend []dto.DivergenceTrendPoint) string {
	if len(trend) == 0 {
		return "healthy"
	}
	latest := trend[len(trend)-1]

	if latest.BroadAvgRate >= 50 && latest.IndustryAvgRate < 50 {
		return "fake_prosperity"
	}
	if latest.BroadAvgRate < 50 && latest.IndustryAvgRate >= 50 {
		return "undercurrent"
	}
	if latest.BroadAvgRate >= 50 && latest.IndustryAvgRate >= 50 {
		return "healthy"
	}
	return "weak"
}

// ============================================================
// 5. 资金抱团度
// ============================================================

func (s *SectorSentimentService) GetConcentration(tradeDate string) ([]dto.ConcentrationItem, error) {
	rows, err := s.repo.GetConcentration(tradeDate)
	if err != nil {
		return nil, fmt.Errorf("资金抱团度查询失败: %w", err)
	}

	// Previous-day high count lookup for trend arrows
	sectorNames := make([]string, len(rows))
	for i, row := range rows {
		sectorNames[i] = row.SectorName
	}
	prevHighMap := make(map[string]repository.PrevHighCount)
	if prev, _ := s.repo.GetPreviousTradeDate(tradeDate); prev != "" {
		prevRows, _ := s.repo.GetPrevHighCounts(prev, sectorNames)
		for _, p := range prevRows {
			if p.Source == "sector_breadth" {
				prevHighMap[p.SectorName] = p
			}
		}
	}

	items := make([]dto.ConcentrationItem, len(rows))
	for i, row := range rows {
		prev := prevHighMap[row.SectorName]
		items[i] = dto.ConcentrationItem{
			SectorName:    row.SectorName,
			RedRate:       row.RedRate,
			TotalStocks:   row.TotalStocks,
			High20dCount:  row.High20dCount,
			High60dCount:  row.High60dCount,
			High250dCount: row.High250dCount,
			High20dPrev:   prev.High20dCount,
			High60dPrev:   prev.High60dCount,
			High250dPrev:  prev.High250dCount,
		}
	}
	return items, nil
}

// ============================================================
// Top-10 leaderboards
// ============================================================

// GetTopSectors returns the full ranked leaderboards for both sources, with the
// highest-volume stock (龙头) attached to each row. The client paginates.
func (s *SectorSentimentService) GetTopSectors(tradeDate string) ([]dto.TopSectorItem, []dto.TopSectorItem, error) {
	topScores, err := s.repo.GetTopSectorScores(tradeDate)
	if err != nil {
		return nil, nil, fmt.Errorf("评分排名查询失败: %w", err)
	}
	topBreadths, err := s.repo.GetTopSectorBreadths(tradeDate)
	if err != nil {
		return nil, nil, fmt.Errorf("宽度排名查询失败: %w", err)
	}

	// Collect sector names for top-stock lookup
	allTopSectors := make([]string, 0, len(topScores)+len(topBreadths))
	for _, r := range topScores {
		allTopSectors = append(allTopSectors, r.SectorName)
	}
	for _, r := range topBreadths {
		allTopSectors = append(allTopSectors, r.SectorName)
	}
	topStockMap, err := s.repo.GetTopStocksBySectors(tradeDate, allTopSectors)
	if err != nil {
		log.Printf("[sector-sentiment] GetTopStocksBySectors failed: %v", err)
		topStockMap = make(map[string]string)
	}

	topScoresDTO := make([]dto.TopSectorItem, len(topScores))
	for i, r := range topScores {
		topScoresDTO[i] = dto.TopSectorItem{
			SectorName:      r.SectorName,
			RankPos:         r.RankPos,
			Score:           r.Score,
			TopStock:        topStockMap[r.SectorName],
			AvgPctChange:    r.AvgPctChange,
			MoneyScore:      r.MoneyScore,
			ProfitScore:     r.ProfitScore,
			LeaderScore:     r.LeaderScore,
			AttackScore:     r.AttackScore,
			ContinuityScore: r.ContinuityScore,
		}
	}
	topBreadthsDTO := make([]dto.TopSectorItem, len(topBreadths))
	for i, r := range topBreadths {
		topBreadthsDTO[i] = dto.TopSectorItem{
			SectorName:          r.SectorName,
			RankPos:             r.RankPos,
			Score:               r.Score,
			TopStock:            topStockMap[r.SectorName],
			AmountRatio:         r.AmountRatio,
			AmountRatioQuantile: r.AmountRatioQuantile,
		}
	}
	return topScoresDTO, topBreadthsDTO, nil
}

// ============================================================
// Amount-ratio quantile drift (成交额占比分位数漂移)
// ============================================================

// GetAmountRatioDrift computes, for each requested sector, a daily time series of
// its amount_ratio (sector turnover / market turnover, %) plus the trailing-window
// percentile rank of that ratio over the past 30/60/180 trading days. A percentile
// of 95 on Pct180 means today's capital share beats 95% of the past 180 days.
func (s *SectorSentimentService) GetAmountRatioDrift(tradeDate string, sectors []string) (*dto.AmountRatioDriftResponse, error) {
	if tradeDate == "" {
		var err error
		tradeDate, err = s.repo.GetLatestTradeDate()
		if err != nil {
			return nil, fmt.Errorf("获取最新交易日失败: %w", err)
		}
	}
	if len(sectors) == 0 {
		return &dto.AmountRatioDriftResponse{TradeDate: tradeDate, Sectors: []dto.SectorAmountRatioDrift{}}, nil
	}

	// Enough history for a 180-day trailing window plus a full chart.
	const historyDays = 360
	sectorRows, err := s.rr.GetSectorDailyAmounts(tradeDate, historyDays, sectors)
	if err != nil {
		return nil, fmt.Errorf("板块成交额查询失败: %w", err)
	}
	marketTotals, err := s.rr.GetMarketAmountTotals(tradeDate, historyDays)
	if err != nil {
		return nil, fmt.Errorf("全市场成交额查询失败: %w", err)
	}

	// Group rows into per-sector ascending-date series.
	type dayVal struct {
		date   string
		amount float64
		pct    float64
	}
	bySector := make(map[string][]dayVal)
	for _, r := range sectorRows {
		if r.TradeDate == "" {
			continue
		}
		bySector[r.SectorName] = append(bySector[r.SectorName], dayVal{date: r.TradeDate, amount: r.Amount, pct: r.PctChange})
	}

	resp := &dto.AmountRatioDriftResponse{TradeDate: tradeDate, Sectors: make([]dto.SectorAmountRatioDrift, 0, len(sectors))}
	seen := map[string]bool{}
	for _, name := range sectors {
		if seen[name] {
			continue
		}
		seen[name] = true
		days := bySector[name]
		if len(days) == 0 {
			continue
		}
		sort.Slice(days, func(i, j int) bool { return days[i].date < days[j].date })

		ratios := make([]float64, len(days))
		cumReturns := make([]float64, len(days))
		cumReturns[0] = 100
		for i, d := range days {
			if total := marketTotals[d.date]; total > 0 {
				ratios[i] = d.amount / total * 100
			}
			if i > 0 {
				cumReturns[i] = cumReturns[i-1] * (1 + d.pct/100)
			}
		}

		// Divergence: amount_ratio trend vs sector price trend (量价背离).
		maAR := movingAverage(ratios, 5)
		divergences := make([]string, len(days))
		arDeltas := make([]float64, len(days))
		priceTrends := make([]float64, len(days))
		for i := range days {
			j := i - divWindow
			if j < 0 {
				continue
			}
			dAR := maAR[i] - maAR[j] // 占比变化（百分点，5日MA）
			var dP float64
			if cumReturns[j] > 0 {
				dP = (cumReturns[i]/cumReturns[j] - 1) * 100 // 近10日累计收益（%）
			}
			arDeltas[i] = dAR
			priceTrends[i] = dP
			switch {
			case dAR > divMinARDelta && dP < -divMinPriceDelta:
				divergences[i] = "top" // 占比升、价跌
			case dAR < -divMinARDelta && dP > divMinPriceDelta:
				divergences[i] = "bottom" // 占比降、价涨
			}
		}

		points := make([]dto.AmountRatioDriftPoint, len(days))
		for i, d := range days {
			points[i] = dto.AmountRatioDriftPoint{
				TradeDate:     d.date,
				AmountRatio:   ratios[i],
				SectorAmount:  d.amount,
				MarketAmount:  marketTotals[d.date],
				PctChange:     d.pct,
				CumReturn:     cumReturns[i],
				PriceTrend10d: priceTrends[i],
				ArDelta10d:    arDeltas[i],
				Divergence:    divergences[i],
				Pct30:         trailingPercentile(ratios, i, 30),
				Pct60:         trailingPercentile(ratios, i, 60),
				Pct180:        trailingPercentile(ratios, i, 180),
			}
		}
		resp.Sectors = append(resp.Sectors, dto.SectorAmountRatioDrift{SectorName: name, Points: points})
	}
	return resp, nil
}

// trailingPercentile returns the percentile (0-100) of values[end] within the
// trailing `window` values ending at `end` — the share of those values that are
// <= values[end]. Returns nil when fewer than `window` values are available.
func trailingPercentile(values []float64, end, window int) *float64 {
	if window <= 0 || end+1 < window {
		return nil
	}
	start := end + 1 - window
	v := values[end]
	cnt := 0
	for i := start; i <= end; i++ {
		if values[i] <= v {
			cnt++
		}
	}
	p := float64(cnt) / float64(window) * 100
	return &p
}

// Divergence-detection parameters (量价背离).
const (
	divWindow        = 10  // 背离检测窗口（交易日）
	divMinARDelta    = 0.2 // 占比5日MA变化的最小幅度（百分点），低于视为噪声
	divMinPriceDelta = 1.0 // 近10日累计收益的最小幅度（%），低于视为噪声
)

// movingAverage returns the trailing simple moving average of values (window
// capped at the available length at the start of the series).
func movingAverage(values []float64, window int) []float64 {
	out := make([]float64, len(values))
	var sum float64
	var cnt int
	for i, v := range values {
		sum += v
		cnt++
		if i >= window {
			sum -= values[i-window]
			cnt--
		}
		out[i] = sum / float64(cnt)
	}
	return out
}

// ============================================================
// Full report
// ============================================================

func (s *SectorSentimentService) GetFullReport(tradeDate string) (*dto.SectorSentimentFullResponse, error) {
	if tradeDate == "" {
		var err error
		tradeDate, err = s.GetLatestTradeDate()
		if err != nil {
			return nil, fmt.Errorf("获取最新交易日期失败: %w", err)
		}
	}
	// Normalize to YYYY-MM-DD (MySQL driver may return full timestamp)
	if len(tradeDate) > 10 {
		tradeDate = tradeDate[:10]
	}

	consistent, err := s.GetConsistentStrength(tradeDate)
	if err != nil {
		log.Printf("[sector-sentiment] consistent strength partial error: %v", err)
		consistent = []dto.ConsistentStrengthItem{}
	}
	// Split the merged list by source so the frontend can render two side-by-side
	// tables (scores from stk_sector_scores, breadths from stk_sector_breadths).
	consistentScores := make([]dto.ConsistentStrengthItem, 0, len(consistent))
	consistentBreadths := make([]dto.ConsistentStrengthItem, 0, len(consistent))
	for _, it := range consistent {
		if it.Source == "sector_score" {
			consistentScores = append(consistentScores, it)
		} else {
			consistentBreadths = append(consistentBreadths, it)
		}
	}

	newFaces, err := s.GetNewFaces(tradeDate)
	if err != nil {
		log.Printf("[sector-sentiment] new faces partial error: %v", err)
		newFaces = []dto.NewFaceItem{}
	}

	iceRecovery, err := s.GetIceRecovery(tradeDate)
	if err != nil {
		log.Printf("[sector-sentiment] ice recovery partial error: %v", err)
		iceRecovery = []dto.IceRecoveryItem{}
	}

	divergence, err := s.GetDivergence(tradeDate)
	if err != nil {
		log.Printf("[sector-sentiment] divergence partial error: %v", err)
		divergence = &dto.DivergenceResponse{}
	}

	concentration, err := s.GetConcentration(tradeDate)
	if err != nil {
		log.Printf("[sector-sentiment] concentration partial error: %v", err)
		concentration = []dto.ConcentrationItem{}
	}

	climbing, err := s.GetClimbingSectors(tradeDate)
	if err != nil {
		log.Printf("[sector-sentiment] climbing sectors partial error: %v", err)
		climbing = []dto.ClimbingSectorItem{}
	}

	// Top-10 leaderboards
	topScoresDTO, topBreadthsDTO, err := s.GetTopSectors(tradeDate)
	if err != nil {
		log.Printf("[sector-sentiment] top sectors partial error: %v", err)
		topScoresDTO = []dto.TopSectorItem{}
		topBreadthsDTO = []dto.TopSectorItem{}
	}

	// Top-5 rising sectors (morning → afternoon), split by data source
	topRisingScores, topRisingBreadths, err := s.GetTopRisingSectors(tradeDate, 5)
	if err != nil {
		log.Printf("[sector-sentiment] top rising sectors partial error: %v", err)
		topRisingScores = []dto.RisingSectorItem{}
		topRisingBreadths = []dto.RisingSectorItem{}
	}

	// Top-5 falling sectors (morning → afternoon), split by data source
	topFallingScores, topFallingBreadths, err := s.GetTopFallingSectors(tradeDate, 5)
	if err != nil {
		log.Printf("[sector-sentiment] top falling sectors partial error: %v", err)
		topFallingScores = []dto.FallingSectorItem{}
		topFallingBreadths = []dto.FallingSectorItem{}
	}

	return &dto.SectorSentimentFullResponse{
		TradeDate:          tradeDate,
		ConsistentScores:   consistentScores,
		ConsistentBreadths: consistentBreadths,
		NewFaces:           newFaces,
		IceRecovery:        iceRecovery,
		Divergence:         divergence,
		Concentration:      concentration,
		ClimbingSectors:    climbing,
		TopScores:          topScoresDTO,
		TopBreadths:        topBreadthsDTO,
		TopRisingScores:    topRisingScores,
		TopRisingBreadths:  topRisingBreadths,
		TopFallingScores:   topFallingScores,
		TopFallingBreadths: topFallingBreadths,
	}, nil
}

// GetClimbingSectors returns sectors steadily climbing the ranks.
func (s *SectorSentimentService) GetClimbingSectors(tradeDate string) ([]dto.ClimbingSectorItem, error) {
	rows, err := s.repo.GetClimbingSectors(tradeDate)
	if err != nil {
		return nil, fmt.Errorf("暗线挖掘查询失败: %w", err)
	}

	// Collect sector names for previous-day high-count lookup
	sectorNames := make([]string, len(rows))
	for i, row := range rows {
		sectorNames[i] = row.SectorName
	}

	prevHighMap := make(map[string]repository.PrevHighCount)
	if prev, _ := s.repo.GetPreviousTradeDate(tradeDate); prev != "" {
		prevRows, _ := s.repo.GetPrevHighCounts(prev, sectorNames)
		for _, p := range prevRows {
			prevHighMap[p.SectorName+"|"+p.Source] = p
		}
	}

	items := make([]dto.ClimbingSectorItem, len(rows))
	for i, row := range rows {
		prevKey := row.SectorName + "|" + row.Source
		prev := prevHighMap[prevKey]
		items[i] = dto.ClimbingSectorItem{
			SectorName:    row.SectorName,
			RankT2:        row.RankT2,
			RankT1:        row.RankT1,
			RankT0:        row.RankT0,
			RankJump:      row.RankJump,
			MoneyT0:       row.MoneyT0,
			Source:        row.Source,
			High20dCount:  row.High20dCount,
			High60dCount:  row.High60dCount,
			High250dCount: row.High250dCount,
			High20dPrev:   prev.High20dCount,
			High60dPrev:   prev.High60dCount,
			High250dPrev:  prev.High250dCount,
		}
	}
	return items, nil
}

// ============================================================
// 7. 盘中排名上升
// ============================================================

// GetTopRisingSectors returns the top N sectors that rose in rank during the day,
// split into two lists: scores (from stk_sector_scores) and breadths (from
// stk_sector_breadths).
func (s *SectorSentimentService) GetTopRisingSectors(tradeDate string, limit int) ([]dto.RisingSectorItem, []dto.RisingSectorItem, error) {
	scores, breadths, err := s.repo.GetTopRisingSectors(tradeDate, limit)
	if err != nil {
		return nil, nil, fmt.Errorf("盘中排名上升查询失败: %w", err)
	}

	toItems := func(rows []repository.RisingSectorRow) []dto.RisingSectorItem {
		items := make([]dto.RisingSectorItem, len(rows))
		for i, r := range rows {
			items[i] = dto.RisingSectorItem{
				SectorName:    r.SectorName,
				Source:        r.Source,
				Rise:          r.Rise,
				MorningRank:   r.MorningRank,
				AfternoonRank: r.AfternoonRank,
			}
		}
		return items
	}
	return toItems(scores), toItems(breadths), nil
}

// GetTopFallingSectors returns the top N sectors that fell in rank during the day,
// split into two lists: scores (from stk_sector_scores) and breadths (from
// stk_sector_breadths).
func (s *SectorSentimentService) GetTopFallingSectors(tradeDate string, limit int) ([]dto.FallingSectorItem, []dto.FallingSectorItem, error) {
	scores, breadths, err := s.repo.GetTopFallingSectors(tradeDate, limit)
	if err != nil {
		return nil, nil, fmt.Errorf("盘中排名下降查询失败: %w", err)
	}

	toItems := func(rows []repository.FallingSectorRow) []dto.FallingSectorItem {
		items := make([]dto.FallingSectorItem, len(rows))
		for i, r := range rows {
			items[i] = dto.FallingSectorItem{
				SectorName:    r.SectorName,
				Source:        r.Source,
				Fall:          r.Fall,
				MorningRank:   r.MorningRank,
				AfternoonRank: r.AfternoonRank,
			}
		}
		return items
	}
	return toItems(scores), toItems(breadths), nil
}

// GetSectorIntradayDrift returns the intraday (morning → afternoon) rank drift of a sector.
func (s *SectorSentimentService) GetSectorIntradayDrift(sectorName, tradeDate, source string) (*dto.IntradayDriftResponse, error) {
	rows, err := s.repo.GetSectorIntradayDrift(sectorName, tradeDate, source)
	if err != nil {
		return nil, fmt.Errorf("盘中漂移数据查询失败: %w", err)
	}
	points := make([]dto.IntradayDriftPoint, len(rows))
	for i, r := range rows {
		points[i] = dto.IntradayDriftPoint{
			SnapshotTime: r.SnapshotTime,
			RankPos:      r.RankPos,
			RankChange:   r.RankChange,
		}
	}
	return &dto.IntradayDriftResponse{
		SectorName:     sectorName,
		TradeDate:      tradeDate,
		Points:         points,
		AbnormalStocks: s.abnormalStocksForSector(sectorName, tradeDate),
	}, nil
}

// abnormalStocksForSector returns the capital-abnormal constituent stocks of a
// sector (matched precisely via stock_sector_relation) for a given trade date.
// The core sector name is mapped back to the full classification names in
// quant_db.sectors using the shared coreSectorName normalization.
func (s *SectorSentimentService) abnormalStocksForSector(coreName, tradeDate string) []dto.IntradayAbnormalStock {
	allNames, err := s.repo.GetAllSectorFullNames()
	if err != nil {
		log.Printf("[sector-sentiment] GetAllSectorFullNames error: %v", err)
		return []dto.IntradayAbnormalStock{}
	}
	fullNames := make([]string, 0)
	for _, name := range allNames {
		if coreSectorName(name) == coreName {
			fullNames = append(fullNames, name)
		}
	}
	if len(fullNames) == 0 {
		return []dto.IntradayAbnormalStock{}
	}

	rows, err := s.repo.GetAbnormalStocksByFullNames(tradeDate, fullNames)
	if err != nil {
		log.Printf("[sector-sentiment] GetAbnormalStocksByFullNames error: %v", err)
		return []dto.IntradayAbnormalStock{}
	}

	// A stock may appear under several classification systems that map to the
	// same core sector, so dedupe by symbol.
	seen := make(map[string]bool)
	result := make([]dto.IntradayAbnormalStock, 0, len(rows))
	for _, r := range rows {
		if seen[r.Symbol] {
			continue
		}
		seen[r.Symbol] = true
		result = append(result, dto.IntradayAbnormalStock{
			Symbol:      r.Symbol,
			Name:        r.Name,
			VolRatio:    r.VolRatio,
			SurgeCount:  r.SurgeCount,
			MaxSurgeRet: r.MaxSurgeRet,
			SurgeTimes:  parseSurgeTimes(r.SurgeTimes),
		})
	}
	return result
}

// parseSurgeTimes turns the stk_capital_abnormal.surge_times text into a list of
// "HH:MM" strings. The stored value is either a JSON array or a comma-separated
// list; both are tolerated.
func parseSurgeTimes(raw string) []string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return []string{}
	}
	if strings.HasPrefix(raw, "[") {
		var arr []string
		if err := json.Unmarshal([]byte(raw), &arr); err == nil {
			out := make([]string, 0, len(arr))
			for _, t := range arr {
				if t = strings.TrimSpace(t); t != "" {
					out = append(out, t)
				}
			}
			return out
		}
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// ============================================================
// Sector Drift
// ============================================================

func (s *SectorSentimentService) GetSectorDrift(sectorName string, days int) (*dto.SectorDriftResponse, error) {
	if days <= 0 {
		days = 30
	}
	rows, err := s.repo.GetSectorDrift(sectorName, days)
	if err != nil {
		return nil, fmt.Errorf("板块漂移数据查询失败: %w", err)
	}

	points := make([]dto.SectorDriftPoint, len(rows))
	// rows come in DESC order; reverse to ASC for chart
	for i, row := range rows {
		points[len(rows)-1-i] = dto.SectorDriftPoint{
			TradeDate:    row.TradeDate,
			RankPos:      row.RankPos,
			RedRate:      row.RedRate,
			ScoreRankPos: row.ScoreRankPos,
		}
	}

	return &dto.SectorDriftResponse{
		SectorName: sectorName,
		Days:       days,
		Points:     points,
	}, nil
}

// GetSectorNames returns distinct industry sector names.
func (s *SectorSentimentService) GetSectorNames() (*dto.SectorListResponse, error) {
	names, err := s.repo.GetSectorNames()
	if err != nil {
		return nil, fmt.Errorf("板块列表查询失败: %w", err)
	}
	filtered := make([]string, 0, len(names))
	for _, n := range names {
		if !s.shouldFilter(n) {
			filtered = append(filtered, n)
		}
	}
	return &dto.SectorListResponse{Sectors: filtered}, nil
}

// GetNewHighStocks returns the new-high stocks for a sector on a given date.
func (s *SectorSentimentService) GetNewHighStocks(sectorName, tradeDate string) (*dto.NewHighStocksResponse, error) {
	rows, err := s.repo.GetNewHighStocks(sectorName, tradeDate)
	if err != nil {
		return nil, fmt.Errorf("新高股票查询失败: %w", err)
	}
	stocks := make([]dto.NewHighStock, len(rows))
	for i, row := range rows {
		stocks[i] = dto.NewHighStock{
			Symbol:    row.Symbol,
			StockName: row.StockName,
			High20d:   row.High20d,
			High60d:   row.High60d,
			High250d:  row.High250d,
			Close:     row.Close,
		}
	}
	return &dto.NewHighStocksResponse{
		SectorName: sectorName,
		TradeDate:  tradeDate,
		Stocks:     stocks,
	}, nil
}
