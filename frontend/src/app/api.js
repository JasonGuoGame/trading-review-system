import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({ baseUrl: '/api' }),
  tagTypes: ['Trade', 'TradeDetail', 'Tags', 'Dashboard', 'Analysis', 'StockPool', 'MarketAttack', 'MarketEarning', 'StrategyPerf', 'TradeChecklist', 'ResearchLab', 'ResearchLabHistory', 'RagAnalysis'],
  endpoints: (builder) => ({
    // === Trades ===
    getTrades: builder.query({
      query: (params) => ({
        url: '/trades',
        params,
      }),
      transformResponse: (res) => res.data,
      providesTags: ['Trade'],
    }),

    getTradeDetail: builder.query({
      query: (id) => `/trades/${id}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, id) => [{ type: 'TradeDetail', id }],
    }),

    createTrade: builder.mutation({
      query: (body) => ({
        url: '/trades',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Trade', 'Dashboard'],
    }),

    updateTrade: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/trades/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        'Trade',
        { type: 'TradeDetail', id },
        'Dashboard',
      ],
    }),

    deleteTrade: builder.mutation({
      query: (id) => ({
        url: `/trades/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Trade', 'Dashboard'],
    }),

    // === Orders ===
    createOrder: builder.mutation({
      query: ({ tradeId, ...body }) => ({
        url: `/trades/${tradeId}/orders`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (result, error, { tradeId }) => [
        { type: 'TradeDetail', id: tradeId },
        'Trade',
        'Dashboard',
      ],
    }),

    updateOrder: builder.mutation({
      query: ({ id, tradeId, ...body }) => ({
        url: `/orders/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { tradeId }) => [
        { type: 'TradeDetail', id: tradeId },
        'Trade',
        'Dashboard',
      ],
    }),

    deleteOrder: builder.mutation({
      query: ({ id, tradeId }) => ({
        url: `/orders/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, { tradeId }) => [
        { type: 'TradeDetail', id: tradeId },
        'Trade',
        'Dashboard',
      ],
    }),

    // === Entry Decision ===
    upsertEntryDecision: builder.mutation({
      query: ({ tradeId, ...body }) => ({
        url: `/trades/${tradeId}/entry-decision`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { tradeId }) => [
        { type: 'TradeDetail', id: tradeId },
      ],
    }),

    // === Exit Plan ===
    upsertExitPlan: builder.mutation({
      query: ({ tradeId, ...body }) => ({
        url: `/trades/${tradeId}/exit-plan`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { tradeId }) => [
        { type: 'TradeDetail', id: tradeId },
      ],
    }),

    // === Review ===
    upsertReview: builder.mutation({
      query: ({ tradeId, ...body }) => ({
        url: `/trades/${tradeId}/review`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { tradeId }) => [
        { type: 'TradeDetail', id: tradeId },
      ],
    }),

    // === Tags ===
    getTags: builder.query({
      query: () => '/tags',
      transformResponse: (res) => res.data,
      providesTags: ['Tags'],
    }),

    createTag: builder.mutation({
      query: (body) => ({
        url: '/tags',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Tags'],
    }),

    setTradeTags: builder.mutation({
      query: ({ tradeId, tag_ids }) => ({
        url: `/trades/${tradeId}/tags`,
        method: 'PUT',
        body: { tag_ids },
      }),
      invalidatesTags: (result, error, { tradeId }) => [
        { type: 'TradeDetail', id: tradeId },
        'Trade',
      ],
    }),

    // === Dashboard ===
    getDashboardSummary: builder.query({
      query: () => '/dashboard/summary',
      transformResponse: (res) => res.data,
      providesTags: ['Dashboard'],
    }),

    getEquityCurve: builder.query({
      query: () => '/dashboard/equity-curve',
      transformResponse: (res) => res.data,
      providesTags: ['Dashboard'],
    }),

    getWinRate: builder.query({
      query: () => '/dashboard/win-rate',
      transformResponse: (res) => res.data,
      providesTags: ['Dashboard'],
    }),

    getRecentTrades: builder.query({
      query: () => '/dashboard/recent-trades',
      transformResponse: (res) => res.data,
      providesTags: ['Dashboard'],
    }),

    getPredictionAccuracy: builder.query({
      query: () => '/dashboard/prediction-accuracy',
      transformResponse: (res) => res.data,
      providesTags: ['Dashboard'],
    }),

    getPredictionDetails: builder.query({
      query: () => '/dashboard/prediction-details',
      transformResponse: (res) => res.data,
      providesTags: ['Dashboard'],
    }),

    // === Analysis ===
    getSignalAnalysis: builder.query({
      query: () => '/analysis/signals',
      transformResponse: (res) => res.data,
      providesTags: ['Analysis'],
    }),

    getTagAnalysis: builder.query({
      query: () => '/analysis/tags',
      transformResponse: (res) => res.data,
      providesTags: ['Analysis'],
    }),

    getMarketAnalysis: builder.query({
      query: () => '/analysis/market',
      transformResponse: (res) => res.data,
      providesTags: ['Analysis'],
    }),

    getExecutionAnalysis: builder.query({
      query: () => '/analysis/execution',
      transformResponse: (res) => res.data,
      providesTags: ['Analysis'],
    }),

    getEmotionAnalysis: builder.query({
      query: () => '/analysis/emotion',
      transformResponse: (res) => res.data,
      providesTags: ['Analysis'],
    }),

    getMistakeAnalysis: builder.query({
      query: () => '/analysis/mistakes',
      transformResponse: (res) => res.data,
      providesTags: ['Analysis'],
    }),

    // === Daily Review ===
    getDailyReview: builder.query({
      query: (date) => `/daily-reviews/${date}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, arg) => [{ type: 'DailyReview', id: arg }],
    }),
    upsertDailyReview: builder.mutation({
      query: ({ date, ...body }) => ({
        url: `/daily-reviews/${date}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { date }) => [
        { type: 'DailyReview', id: date },
        'Analysis',
      ],
    }),

    // === Market Breadth ===
    getMarketBreadth: builder.query({
      query: (date) => `/market-breadth/${date}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, arg) => [{ type: 'MarketBreadth', id: arg }],
    }),
    getTopSectorScores: builder.query({
      query: ({ trade_date, limit = 3 }) => `/market-breadth/top-sectors?trade_date=${trade_date}&limit=${limit}`,
      transformResponse: (res) => res.data,
    }),
    getIntradayTurnover: builder.query({
      query: (date) => `/market-breadth/intraday-turnover?date=${date}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, arg) => [{ type: 'MarketBreadth', id: arg }],
    }),
    getMarketRisingSectors: builder.query({
      query: ({ trade_date, limit = 5, snapshot_time, merge = 1 }) => {
        const params = new URLSearchParams({ trade_date, limit, merge });
        if (snapshot_time) params.set('snapshot_time', snapshot_time);
        return `/market-breadth/rising-sectors?${params.toString()}`;
      },
      transformResponse: (res) => res.data,
      providesTags: (result, error, arg) => [{ type: 'MarketBreadth', id: arg?.trade_date }],
    }),
    getMarketSnapshotTimes: builder.query({
      query: ({ trade_date }) => `/market-breadth/snapshot-times?trade_date=${trade_date}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, arg) => [{ type: 'MarketBreadth', id: arg?.trade_date }],
    }),
    upsertMarketBreadth: builder.mutation({
      query: ({ date, ...body }) => ({
        url: `/market-breadth/${date}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { date }) => [
        { type: 'MarketBreadth', id: date },
        'Dashboard', // Since dashboard will show market breadth
      ],
    }),
    // === Abnormal Capital ===
    getAbnormalCapital: builder.query({
      query: (params) => ({
        url: '/abnormal-capital',
        params,
      }),
      transformResponse: (res) => res.data,
      providesTags: ['AbnormalCapital'],
    }),
    getAbnormalSectors: builder.query({
      query: (params) => ({
        url: '/abnormal-capital/sectors',
        params,
      }),
      transformResponse: (res) => res.data,
      providesTags: ['AbnormalCapital'],
    }),

    // === Sector Fund Flow ===
    getSectorFundFlow: builder.query({
      query: (params) => ({
        url: '/sector-fund-flow',
        params,
      }),
      transformResponse: (res) => res.data,
    }),
    getSectorTrend: builder.query({
      query: (params) => ({
        url: '/sector-fund-flow/trend',
        params,
      }),
      transformResponse: (res) => res.data,
    }),

    // === Stock Pool ===
    getStockPool: builder.query({
      query: (params) => ({
        url: '/stock-pool',
        params,
      }),
      transformResponse: (res) => res.data,
      providesTags: ['StockPool'],
    }),
    getStockPoolCounts: builder.query({
      query: () => '/stock-pool/counts',
      transformResponse: (res) => res.data,
      providesTags: ['StockPool'],
    }),
    getStockDetail: builder.query({
      query: (symbol) => `/stock-pool/${symbol}/detail`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, symbol) => [{ type: 'StockPool', id: symbol }],
    }),
    searchStockPool: builder.query({
      query: (params) => ({
        url: '/stock-pool/search',
        params,
      }),
      transformResponse: (res) => res.data,
    }),
    createStockPool: builder.mutation({
      query: (body) => ({
        url: '/stock-pool',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['StockPool'],
    }),
    updateStockPoolStatus: builder.mutation({
      query: ({ id, status }) => ({
        url: `/stock-pool/${id}`,
        method: 'PUT',
        body: { status },
      }),
      invalidatesTags: ['StockPool'],
    }),
    setWatchFocus: builder.mutation({
      query: (params) => ({
        url: '/stock-pool/watch-focus',
        method: 'PUT',
        params: {
          symbol: params.symbol,
          trade_date: params.trade_date,
          pool_type: params.pool_type,
          status: params.status,
        },
        body: { focus: params.focus },
      }),
      invalidatesTags: ['StockPool'],
    }),
    deleteStockPool: builder.mutation({
      query: (params) => ({
        url: '/stock-pool',
        method: 'DELETE',
        params,
      }),
      invalidatesTags: ['StockPool'],
    }),
    updateStockPrediction: builder.mutation({
      query: (params) => ({
        url: '/stock-pool/prediction',
        method: 'PUT',
        params: {
          symbol: params.symbol,
          trade_date: params.trade_date,
          pool_type: params.pool_type,
          status: params.status,
        },
        body: {
          prediction_flag: params.prediction_flag,
          prediction_detail: params.prediction_detail,
          viewpoint: params.viewpoint,
        },
      }),
      invalidatesTags: (result, error, { symbol }) => [
        { type: 'StockPool', id: symbol },
        'StockPool',
      ],
    }),
    // === Market Earning Effect ===
    getMarketEarningEffect: builder.query({
      query: () => '/market-earning-effect',
      transformResponse: (res) => res.data,
      providesTags: ['MarketEarning'],
    }),

    // === Strategy Performance ===
    getStrategyPerformance: builder.query({
      query: (days = 10) => `/strategy-performance?days=${days}`,
      transformResponse: (res) => res.data,
      providesTags: ['StrategyPerf'],
    }),

    // === Trade Checklist ===
    getTradeChecklist: builder.query({
      query: (date) => `/trade-checklist/${date}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, date) => [{ type: 'TradeChecklist', id: date }],
    }),
    upsertTradeChecklist: builder.mutation({
      query: ({ date, ...body }) => ({
        url: `/trade-checklist/${date}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { date }) => [{ type: 'TradeChecklist', id: date }],
    }),

    // === Strategy Score Analysis ===
    getStrategyScoreAnalysis: builder.query({
      query: ({ strategy, days = 30 }) => `/strategy-analysis/trend?strategy=${encodeURIComponent(strategy)}&days=${days}`,
      transformResponse: (res) => res.data,
    }),

    getMarketBreadthBuckets: builder.query({
      query: ({ strategy, days = 30 }) => `/strategy-analysis/market-breadth-buckets?strategy=${encodeURIComponent(strategy)}&days=${days}`,
      transformResponse: (res) => res.data,
    }),

    getStrategyStocks: builder.query({
      query: (params) => ({
        url: '/strategy-analysis/stocks',
        params,
      }),
      transformResponse: (res) => res.data,
    }),

    getStatusHeatmap: builder.query({
      query: ({ days = 30 }) => `/strategy-analysis/status-heatmap?days=${days}`,
      transformResponse: (res) => res.data,
    }),

    getModeRanking: builder.query({
      query: ({ days = 30 }) => `/strategy-analysis/mode-ranking?days=${days}`,
      transformResponse: (res) => res.data,
    }),

    getStatusRanking: builder.query({
      query: ({ strategy, days = 30 }) => `/strategy-analysis/status-ranking?strategy=${encodeURIComponent(strategy)}&days=${days}`,
      transformResponse: (res) => res.data,
    }),

    getAdvancerBucketStocks: builder.query({
      query: (params) => ({
        url: '/strategy-analysis/advancer-bucket-stocks',
        params,
      }),
      transformResponse: (res) => res.data,
    }),

    getStatusScoreTrend: builder.query({
      query: (params) => ({
        url: '/strategy-analysis/status-score-trend',
        params,
      }),
      transformResponse: (res) => res.data,
    }),

    // === Market Attack ===
    getTopMarketAttacks: builder.query({
      query: (params) => ({
        url: '/market-attack/top',
        params,
      }),
      transformResponse: (res) => res.data,
      providesTags: ['MarketAttack'],
    }),
    getSectorAttackDetail: builder.query({
      query: ({ name, ...params }) => ({
        url: `/market-attack/sector/${name}`,
        params,
      }),
      transformResponse: (res) => res.data,
      providesTags: (result, error, { name }) => [{ type: 'MarketAttack', id: name }],
    }),
    getSectorAttackTrend: builder.query({
      query: (params) => ({
        url: '/market-attack/trend',
        params,
      }),
      transformResponse: (res) => res.data,
    }),
    getMarketAttackStocks: builder.query({
      query: (params) => ({
        url: '/market-attack/stocks',
        params,
      }),
      transformResponse: (res) => res.data,
    }),
    getTopVolumeStocks: builder.query({
      query: (tradeDate) => `/market-attack/top-volume?trade_date=${tradeDate}`,
      transformResponse: (res) => res.data,
    }),
    getLimitSummary: builder.query({
      query: (tradeDate) => `/market-attack/limit-summary?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getLimitStocks: builder.query({
      query: ({ trade_date, sector_name, event_type }) => {
        const params = new URLSearchParams({ trade_date: trade_date || '' })
        if (sector_name) params.set('sector_name', sector_name)
        if (event_type) params.set('event_type', event_type)
        return `/market-attack/limit-stocks?${params.toString()}`
      },
      transformResponse: (res) => res.data,
    }),
    getLimitBoardStocks: builder.query({
      query: (tradeDate) => `/market-attack/limit-board-stocks?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getSectorVolumeRanking: builder.query({
      query: (tradeDate) => `/market-attack/sector-volume?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),

    // === Chip Monitor ===
    getChipLatestDate: builder.query({
      query: () => '/chip-monitor/latest-date',
      transformResponse: (res) => res.data,
    }),
    getChipRadar: builder.query({
      query: (tradeDate) => `/chip-monitor/radar?trade_date=${tradeDate}`,
      transformResponse: (res) => res.data,
    }),
    getChipAccumulation: builder.query({
      query: (tradeDate) => `/chip-monitor/accumulation?trade_date=${tradeDate}`,
      transformResponse: (res) => res.data,
    }),
    getChipPeakMove: builder.query({
      query: (tradeDate) => `/chip-monitor/peak-move?trade_date=${tradeDate}`,
      transformResponse: (res) => res.data,
    }),
    getChipDivergence: builder.query({
      query: (tradeDate) => `/chip-monitor/divergence?trade_date=${tradeDate}`,
      transformResponse: (res) => res.data,
    }),
    getChipDistribution: builder.query({
      query: (tradeDate) => `/chip-monitor/distribution?trade_date=${tradeDate}`,
      transformResponse: (res) => res.data,
    }),
    searchChipStock: builder.query({
      query: ({ q, tradeDate }) => `/chip-monitor/search?q=${encodeURIComponent(q)}&trade_date=${tradeDate}`,
      transformResponse: (res) => res.data,
    }),

    // === Market Temperature ===
    getMarketTemperature: builder.query({
      query: (params) => ({
        url: '/market-temperature',
        params,
      }),
      transformResponse: (res) => res.data,
    }),
    getMarketTemperatureLatestDate: builder.query({
      query: () => '/market-temperature/latest-date',
      transformResponse: (res) => res.data,
    }),
    getMarketTemperatureSectorDrill: builder.query({
      query: (params) => ({
        url: '/market-temperature/sector-drill',
        params,
      }),
      transformResponse: (res) => res.data,
    }),
    getMarketTemperatureRSIStocks: builder.query({
      query: (params) => ({
        url: '/market-temperature/rsi-stocks',
        params,
      }),
      transformResponse: (res) => res.data,
    }),

    // === Sector Sentiment ===
    getSectorSentimentLatestDate: builder.query({
      query: () => '/sector-sentiment/latest-date',
      transformResponse: (res) => res.data,
    }),
    getConsistentStrength: builder.query({
      query: (tradeDate) => `/sector-sentiment/consistent-strength?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getNewFaces: builder.query({
      query: (tradeDate) => `/sector-sentiment/new-faces?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getIceRecovery: builder.query({
      query: (tradeDate) => `/sector-sentiment/ice-recovery?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getSectorDivergence: builder.query({
      query: (tradeDate) => `/sector-sentiment/divergence?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getConcentration: builder.query({
      query: (tradeDate) => `/sector-sentiment/concentration?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getTopSectors: builder.query({
      query: (tradeDate) => `/sector-sentiment/top-sectors?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getTopRisingSectors: builder.query({
      query: (tradeDate) => `/sector-sentiment/top-rising?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getTopFallingSectors: builder.query({
      query: (tradeDate) => `/sector-sentiment/top-falling?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getFullReport: builder.query({
      query: (tradeDate) => `/sector-sentiment/full-report?trade_date=${tradeDate}`,
      transformResponse: (res) => res.data,
    }),
    getSectorNames: builder.query({
      query: () => '/sector-sentiment/sectors',
      transformResponse: (res) => res.data,
    }),
    getClimbingSectors: builder.query({
      query: (tradeDate) => `/sector-sentiment/climbing-sectors?trade_date=${tradeDate || ''}`,
      transformResponse: (res) => res.data,
    }),
    getSectorDrift: builder.query({
      query: ({ sector_name, days = 30 }) => `/sector-sentiment/sector-drift?sector_name=${encodeURIComponent(sector_name)}&days=${days}`,
      transformResponse: (res) => res.data,
    }),
    getAmountRatioDrift: builder.query({
      query: ({ sectors = [], trade_date = '' }) => `/sector-sentiment/amount-ratio-drift?sectors=${encodeURIComponent(sectors.join(','))}&trade_date=${trade_date || ''}`,
      transformResponse: (res) => res.data,
    }),
    getIntradayDrift: builder.query({
      query: ({ sector_name, trade_date, source = 'sector_score' }) => `/sector-sentiment/intraday-drift?sector_name=${encodeURIComponent(sector_name)}&trade_date=${trade_date || ''}&source=${source}`,
      transformResponse: (res) => res.data,
    }),
    getNewHighStocks: builder.query({
      query: ({ sector_name, trade_date }) => `/sector-sentiment/new-high-stocks?sector_name=${encodeURIComponent(sector_name)}&trade_date=${trade_date || ''}`,
      transformResponse: (res) => res.data,
    }),

    // === RAG AI Analysis ===
    analyzeRag: builder.mutation({
      query: (body) => ({
        url: '/rag/analyze',
        method: 'POST',
        body,
      }),
      transformResponse: (res) => res.data,
    }),
    getRagHotTopics: builder.query({
      query: () => '/rag/hot-topics',
      transformResponse: (res) => res.data,
    }),
    getRagAuthors: builder.query({
      query: () => '/rag/authors',
      transformResponse: (res) => res.data,
    }),

    // === Research Lab ===
    getSavedSqls: builder.query({
      query: () => '/research-lab/saved',
      transformResponse: (res) => res.data,
      providesTags: ['ResearchLab'],
    }),
    createSavedSql: builder.mutation({
      query: (body) => ({ url: '/research-lab/saved', method: 'POST', body }),
      invalidatesTags: ['ResearchLab'],
    }),
    updateSavedSql: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/research-lab/saved/${id}`, method: 'PUT', body }),
      invalidatesTags: ['ResearchLab'],
    }),
    deleteSavedSql: builder.mutation({
      query: (id) => ({ url: `/research-lab/saved/${id}`, method: 'DELETE' }),
      invalidatesTags: ['ResearchLab'],
    }),
    executeSql: builder.mutation({
      query: (body) => ({ url: '/research-lab/execute', method: 'POST', body }),
      transformResponse: (res) => res.data,
    }),
    getSqlHistory: builder.query({
      query: (limit = 20) => `/research-lab/history?limit=${limit}`,
      transformResponse: (res) => res.data,
      providesTags: ['ResearchLabHistory'],
    }),
    clearSqlHistory: builder.mutation({
      query: (days = 30) => ({ url: `/research-lab/history?days=${days}`, method: 'DELETE' }),
      invalidatesTags: ['ResearchLabHistory'],
    }),

    // === ETF Cockpit ===
    getEtfMeta: builder.query({
      query: () => '/etf/meta',
      transformResponse: (res) => res.data,
    }),
    getEtfOverview: builder.query({
      query: (params) => ({ url: '/etf/overview', params }),
      transformResponse: (res) => res.data,
    }),
    getEtfCapitalMonitor: builder.query({
      query: (params) => ({ url: '/etf/capital-monitor', params }),
      transformResponse: (res) => res.data,
    }),
    getEtfIndustries: builder.query({
      query: (params) => ({ url: '/etf/industries', params }),
      transformResponse: (res) => res.data,
    }),
    getEtfIndustryEtfs: builder.query({
      query: (params) => ({ url: '/etf/industry-etfs', params }),
      transformResponse: (res) => res.data,
    }),
    getEtfRotation: builder.query({
      query: (params) => ({ url: '/etf/rotation', params }),
      transformResponse: (res) => res.data,
    }),
    getEtfRanking: builder.query({
      query: (params) => ({ url: '/etf/ranking', params }),
      transformResponse: (res) => res.data,
    }),
    getEtfDetail: builder.query({
      query: (params) => ({ url: '/etf/detail', params }),
      transformResponse: (res) => res.data,
    }),

    // === Relative Rotation ===
    getRelativeRotationLatestDate: builder.query({
      query: () => '/relative-rotation/latest-date',
      transformResponse: (res) => res.data,
    }),
    getRelativeRotation: builder.query({
      query: (params) => ({ url: '/relative-rotation', params }),
      transformResponse: (res) => res.data,
    }),
    getRelativeRotationSectors: builder.query({
      query: () => '/relative-rotation/sectors',
      transformResponse: (res) => res.data,
    }),
  }),
})

export const {
  useGetTradesQuery,
  useGetTradeDetailQuery,
  useCreateTradeMutation,
  useUpdateTradeMutation,
  useDeleteTradeMutation,
  useCreateOrderMutation,
  useUpdateOrderMutation,
  useDeleteOrderMutation,
  useUpsertEntryDecisionMutation,
  useUpsertExitPlanMutation,
  useUpsertReviewMutation,
  useGetTagsQuery,
  useCreateTagMutation,
  useSetTradeTagsMutation,
  useGetDashboardSummaryQuery,
  useGetEquityCurveQuery,
  useGetWinRateQuery,
  useGetRecentTradesQuery,
  useGetPredictionAccuracyQuery,
  useGetPredictionDetailsQuery,
  useGetSignalAnalysisQuery,
  useGetTagAnalysisQuery,
  useGetMarketAnalysisQuery,
  useGetExecutionAnalysisQuery,
  useGetEmotionAnalysisQuery,
  useGetMistakeAnalysisQuery,
  useGetDailyReviewQuery,
  useUpsertDailyReviewMutation,
  useGetMarketBreadthQuery,
  useGetTopSectorScoresQuery,
  useGetIntradayTurnoverQuery,
  useGetMarketRisingSectorsQuery,
  useGetMarketSnapshotTimesQuery,
  useUpsertMarketBreadthMutation,
  useGetAbnormalCapitalQuery,
  useGetAbnormalSectorsQuery,
  useGetSectorFundFlowQuery,
  useGetSectorTrendQuery,
  useGetStockPoolQuery,
  useGetStockPoolCountsQuery,
  useSearchStockPoolQuery,
  useGetStockDetailQuery,
  useCreateStockPoolMutation,
  useUpdateStockPoolStatusMutation,
  useSetWatchFocusMutation,
  useDeleteStockPoolMutation,
  useUpdateStockPredictionMutation,
  useGetMarketEarningEffectQuery,
  useGetStrategyPerformanceQuery,
  useGetStrategyScoreAnalysisQuery,
  useGetMarketBreadthBucketsQuery,
  useGetStrategyStocksQuery,
  useGetStatusHeatmapQuery,
  useGetModeRankingQuery,
  useGetStatusRankingQuery,
  useGetStatusScoreTrendQuery,
  useGetAdvancerBucketStocksQuery,
  useGetTradeChecklistQuery,
  useUpsertTradeChecklistMutation,
  useGetTopMarketAttacksQuery,
  useGetSectorAttackDetailQuery,
  useGetSectorAttackTrendQuery,
  useGetMarketAttackStocksQuery,
  useGetTopVolumeStocksQuery,
  useGetLimitSummaryQuery,
  useLazyGetLimitStocksQuery,
  useLazyGetLimitBoardStocksQuery,
  useGetSectorVolumeRankingQuery,
  useGetChipLatestDateQuery,
  useGetChipRadarQuery,
  useGetChipAccumulationQuery,
  useGetChipPeakMoveQuery,
  useGetChipDivergenceQuery,
  useGetChipDistributionQuery,
  useSearchChipStockQuery,
  useLazySearchChipStockQuery,
  useGetSectorSentimentLatestDateQuery,
  useGetMarketTemperatureQuery,
  useGetMarketTemperatureLatestDateQuery,
  useGetMarketTemperatureSectorDrillQuery,
  useGetMarketTemperatureRSIStocksQuery,
  useGetConsistentStrengthQuery,
  useGetNewFacesQuery,
  useGetIceRecoveryQuery,
  useGetSectorDivergenceQuery,
  useGetConcentrationQuery,
  useGetTopSectorsQuery,
  useGetTopRisingSectorsQuery,
  useGetTopFallingSectorsQuery,
  useGetFullReportQuery,
  useGetSectorNamesQuery,
  useGetSectorDriftQuery,
  useLazyGetSectorDriftQuery,
  useGetAmountRatioDriftQuery,
  useLazyGetIntradayDriftQuery,
  useLazyGetNewHighStocksQuery,
  useGetClimbingSectorsQuery,
  useGetSavedSqlsQuery,
  useCreateSavedSqlMutation,
  useUpdateSavedSqlMutation,
  useDeleteSavedSqlMutation,
  useExecuteSqlMutation,
  useGetSqlHistoryQuery,
  useClearSqlHistoryMutation,
  useAnalyzeRagMutation,
  useGetRagHotTopicsQuery,
  useGetRagAuthorsQuery,
  useGetEtfMetaQuery,
  useGetEtfOverviewQuery,
  useGetEtfCapitalMonitorQuery,
  useGetEtfIndustriesQuery,
  useGetEtfIndustryEtfsQuery,
  useGetEtfRotationQuery,
  useGetEtfRankingQuery,
  useGetEtfDetailQuery,
  useGetRelativeRotationLatestDateQuery,
  useGetRelativeRotationQuery,
  useGetRelativeRotationSectorsQuery,
} = apiSlice
