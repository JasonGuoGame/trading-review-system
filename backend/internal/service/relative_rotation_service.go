package service

import (
	"sort"
	"strings"

	"trading-review-system/backend/internal/dto"
	"trading-review-system/backend/internal/repository"
)

type RelativeRotationService struct {
	repo      *repository.RelativeRotationRepository
	blacklist []string
}

func NewRelativeRotationService(repo *repository.RelativeRotationRepository, blacklist []string) *RelativeRotationService {
	return &RelativeRotationService{repo: repo, blacklist: blacklist}
}

// GetLatestTradeDate returns the most recent trade_date in stk_daily_kline.
func (s *RelativeRotationService) GetLatestTradeDate() (string, error) {
	return s.repo.GetLatestTradeDate()
}

func (s *RelativeRotationService) shouldFilter(name string) bool {
	for _, kw := range s.blacklist {
		if strings.Contains(name, kw) {
			return true
		}
	}
	return false
}

// ListSectors returns every non-blacklisted sector name available for manual
// selection, sorted alphabetically (with stock counts preserved).
func (s *RelativeRotationService) ListSectors() ([]dto.RotationSectorOption, error) {
	rows, err := s.repo.ListSectorNames()
	if err != nil {
		return nil, err
	}
	out := make([]dto.RotationSectorOption, 0, len(rows))
	for _, r := range rows {
		if s.shouldFilter(r.SectorName) {
			continue
		}
		out = append(out, dto.RotationSectorOption{Name: r.SectorName, StockCount: r.StockCnt})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out, nil
}

// emaSeries computes an n-period exponential moving average, in input order.
func emaSeries(vals []float64, n int) []float64 {
	out := make([]float64, len(vals))
	if len(vals) == 0 {
		return out
	}
	k := 2.0 / float64(n+1)
	out[0] = vals[0]
	for i := 1; i < len(vals); i++ {
		out[i] = vals[i]*k + out[i-1]*(1-k)
	}
	return out
}

// GetRadar builds the phase-plane series for the explicitly requested sectors.
// X is the relative volume strength (EMA(share,5)/EMA(share,20) - 1); Y is its
// momentum (X - EMA(X,5)). Both are computed on the sector's amount share, not
// raw amount, so market-wide volume swings are normalized away.
func (s *RelativeRotationService) GetRadar(tradeDate string, days int, sectorNames []string) (*dto.RelativeRotationResponse, error) {
	if days <= 0 {
		days = 25
	}
	if tradeDate == "" {
		latest, err := s.repo.GetLatestTradeDate()
		if err != nil {
			return nil, err
		}
		tradeDate = latest
	}
	if len(tradeDate) > 10 {
		tradeDate = tradeDate[:10]
	}

	// Dedupe + trim requested sectors.
	seen := make(map[string]bool, len(sectorNames))
	requested := make([]string, 0, len(sectorNames))
	for _, n := range sectorNames {
		n = strings.TrimSpace(n)
		if n == "" || seen[n] {
			continue
		}
		seen[n] = true
		requested = append(requested, n)
	}
	if len(requested) == 0 {
		return &dto.RelativeRotationResponse{TradeDate: tradeDate, Dates: []string{}, Sectors: []dto.RotationSector{}}, nil
	}

	rawDays := days + 40 // warm-up so EMA20 and EMA(X,5) are settled by the display window

	rows, err := s.repo.GetSectorDailyAmounts(tradeDate, rawDays, requested)
	if err != nil {
		return nil, err
	}
	totals, err := s.repo.GetMarketAmountTotals(tradeDate, rawDays)
	if err != nil {
		return nil, err
	}

	// Global ascending date axis.
	dateSet := make(map[string]bool)
	for _, r := range rows {
		dateSet[r.TradeDate] = true
	}
	dates := make([]string, 0, len(dateSet))
	for d := range dateSet {
		dates = append(dates, d)
	}
	sort.Strings(dates)
	if len(dates) == 0 {
		return &dto.RelativeRotationResponse{TradeDate: tradeDate, Dates: []string{}, Sectors: []dto.RotationSector{}}, nil
	}
	dateIdx := make(map[string]int, len(dates))
	for i, d := range dates {
		dateIdx[d] = i
	}

	// Per-sector series aligned to the global date axis.
	type sectorSeries struct {
		name   string
		share  []float64 // 成交额占比 (0..1)
		amount []float64
		pct    []float64
	}
	byName := make(map[string]*sectorSeries)
	for _, r := range rows {
		sr := byName[r.SectorName]
		if sr == nil {
			sr = &sectorSeries{
				name:   r.SectorName,
				share:  make([]float64, len(dates)),
				amount: make([]float64, len(dates)),
				pct:    make([]float64, len(dates)),
			}
			byName[r.SectorName] = sr
		}
		idx, ok := dateIdx[r.TradeDate]
		if !ok {
			continue
		}
		sr.amount[idx] = r.Amount
		sr.pct[idx] = r.PctChange
		if total := totals[r.TradeDate]; total > 0 {
			sr.share[idx] = r.Amount / total
		}
	}

	// Preserve request order.
	start := len(dates) - days
	if start < 0 {
		start = 0
	}
	displayDates := dates[start:]

	sectors := make([]dto.RotationSector, 0, len(requested))
	for _, name := range requested {
		sr, ok := byName[name]
		if !ok {
			continue
		}
		ema5 := emaSeries(sr.share, 5)
		ema20 := emaSeries(sr.share, 20)
		x := make([]float64, len(dates))
		for i := range dates {
			if ema20[i] > 0 {
				x[i] = ema5[i]/ema20[i] - 1
			}
		}
		emax := emaSeries(x, 5)
		pts := make([]dto.RotationPoint, 0, len(displayDates))
		for i := start; i < len(dates); i++ {
			pts = append(pts, dto.RotationPoint{
				TradeDate: dates[i],
				X:         x[i],
				Y:         x[i] - emax[i],
				Share:     sr.share[i] * 100,
				PctChange: sr.pct[i],
				Amount:    sr.amount[i],
			})
		}
		sectors = append(sectors, dto.RotationSector{SectorName: name, Points: pts})
	}

	return &dto.RelativeRotationResponse{
		TradeDate: tradeDate,
		Dates:     displayDates,
		Sectors:   sectors,
	}, nil
}
