import React, { useState, useEffect } from 'react';
import { Typography, Card, Row, Col, Tag, Checkbox, Button, Spin, Collapse, Progress, message, DatePicker, Select, Segmented, Pagination, Modal, Table, Empty, Tooltip } from 'antd';
import {
  CheckCircleOutlined, CloseCircleOutlined, ThunderboltOutlined,
  RiseOutlined, FallOutlined, AimOutlined, CalendarOutlined,
  FireOutlined, FundOutlined, WarningOutlined, SaveOutlined,
  CaretRightOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import {
  useGetMarketBreadthQuery, useGetTopSectorScoresQuery, useGetIntradayTurnoverQuery, useGetMarketRisingSectorsQuery, useGetMarketSnapshotTimesQuery, useGetRecentTradesQuery,
  useGetSectorFundFlowQuery, useGetTopMarketAttacksQuery,
  useGetMarketEarningEffectQuery, useGetStockPoolQuery,
  useGetTradeChecklistQuery, useUpsertTradeChecklistMutation,
  useLazyGetLimitStocksQuery, useLazyGetLimitBoardStocksQuery,
} from '../app/api';

const { Title, Text } = Typography;
const { Panel } = Collapse;

const MarketPhaseBadge = ({ advancers, decliners, limitUp, limitDown }) => {
  const total = advancers + decliners;
  const upRatio = total > 0 ? advancers / total : 0;
  if (upRatio >= 0.6 && limitUp > 50) {
    return <Tag color="red" style={{ fontSize: 16, padding: '4px 16px' }}>🚀 主升期</Tag>;
  }
  if (upRatio <= 0.35 || limitDown > 50) {
    return <Tag color="blue" style={{ fontSize: 16, padding: '4px 16px' }}>❄️ 退潮期</Tag>;
  }
  return <Tag color="orange" style={{ fontSize: 16, padding: '4px 16px' }}>🌊 震荡期</Tag>;
};

const getPositionAdvice = (advancers, decliners) => {
  const total = advancers + decliners;
  const upRatio = total > 0 ? advancers / total : 0;
  if (upRatio >= 0.6) return { range: '60%-100%', color: '#52c41a', label: '可积极做多' };
  if (upRatio <= 0.35) return { range: '0%-20%', color: '#ff4d4f', label: '优先空仓' };
  return { range: '30%-50%', color: '#faad14', label: '降低仓位，快进快出' };
};

const StepHeader = ({ step, title, icon, passed }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
    <span style={{ fontSize: 22 }}>{icon}</span>
    <Text strong style={{ color: '#fff', fontSize: 15 }}>STEP {step}：{title}</Text>
    {passed === true && <Tag color="success" style={{ marginLeft: 8 }}>✅ 通过</Tag>}
    {passed === false && <Tag color="error" style={{ marginLeft: 8 }}>❌ 不通过</Tag>}
  </div>
);

const StatCard = ({ label, value, suffix = '', color = '#fff', sub, small, onClick }) => (
  <div
    onClick={onClick}
    title={onClick ? '点击查看详情' : undefined}
    style={{
      background: onClick ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)',
      borderRadius: 8,
      padding: small ? '8px 10px' : '12px 16px',
      textAlign: 'center',
      border: '1px solid rgba(255,255,255,0.06)',
      height: '100%',
      cursor: onClick ? 'pointer' : 'default',
    }}
  >
    <Text type="secondary" style={{ fontSize: small ? 10 : 11 }}>{label}</Text>
    <div style={{ fontSize: small ? 18 : 24, fontWeight: 700, color, lineHeight: 1.3 }}>{value}{suffix}</div>
    {sub && <Text type="secondary" style={{ fontSize: 10 }}>{sub}</Text>}
  </div>
);

// 亿元累计成交额格式化：≥1万亿时显示万亿，否则显示亿
const formatYi = (v) => (v >= 10000 ? `${(v / 10000).toFixed(2)}万亿` : `${v.toFixed(0)}亿`);

const TradePlaybook = () => {
  const [selectedDate, setSelectedDate] = useState(dayjs());
  const selectedDateStr = selectedDate.format('YYYY-MM-DD');
  const isToday = selectedDateStr === dayjs().format('YYYY-MM-DD');
  const [checkItems, setCheckItems] = useState({});

  // 涨跌停 / 最高连板 明细弹窗
  const [limitModal, setLimitModal] = useState(null); // { title, mode: 'limit' | 'board' }
  const [triggerLimitStocks, { data: limitStocksData, isFetching: limitStocksLoading }] = useLazyGetLimitStocksQuery();
  const [triggerBoardStocks, { data: boardStocksData, isFetching: boardStocksLoading }] = useLazyGetLimitBoardStocksQuery();

  const openLimitModal = (eventType, title) => {
    setLimitModal({ title, mode: 'limit' });
    triggerLimitStocks({ trade_date: selectedDateStr, event_type: eventType });
  };
  const openBoardModal = () => {
    setLimitModal({ title: '最高连板', mode: 'board' });
    triggerBoardStocks(selectedDateStr);
  };
  const closeLimitModal = () => setLimitModal(null);

  const { data: breadth } = useGetMarketBreadthQuery(selectedDateStr, { refetchOnMountOrArgChange: true });
  const { data: topSectorScoresRaw } = useGetTopSectorScoresQuery({ trade_date: selectedDateStr, limit: 3 }, { refetchOnMountOrArgChange: true });
  const topSectorScores = Array.isArray(topSectorScoresRaw) ? topSectorScoresRaw : [];
  const { data: intradayTurnover } = useGetIntradayTurnoverQuery(selectedDateStr, { refetchOnMountOrArgChange: true });
  const [selectedSnapshot, setSelectedSnapshot] = useState(null);
  const [mergeCount, setMergeCount] = useState(1);
  const [topSectorPage, setTopSectorPage] = useState(1);
  const { data: snapshotTimesRaw } = useGetMarketSnapshotTimesQuery({ trade_date: selectedDateStr }, { refetchOnMountOrArgChange: true });
  const snapshotTimes = Array.isArray(snapshotTimesRaw) ? snapshotTimesRaw : [];

  // 根据合并条数生成可选窗口：单条时列出全部快照；合并 N 条时列出连续 N 条的滑动窗口（起→止）。
  const snapshotOptions = (() => {
    if (mergeCount <= 1) {
      return snapshotTimes.map((t) => ({ value: t, label: t.slice(11) }));
    }
    const opts = [];
    for (let i = mergeCount - 1; i < snapshotTimes.length; i++) {
      const start = snapshotTimes[i - mergeCount + 1];
      const end = snapshotTimes[i];
      opts.push({ value: end, label: `${start.slice(11)}→${end.slice(11)}` });
    }
    return opts;
  })();
  const latestWindow = snapshotOptions.length > 0 ? snapshotOptions[snapshotOptions.length - 1].value : '';
  const effectiveSnapshot = selectedSnapshot || latestWindow;
  const { data: risingSectorsRaw } = useGetMarketRisingSectorsQuery(
    { trade_date: selectedDateStr, limit: 5, snapshot_time: effectiveSnapshot || undefined, merge: mergeCount },
    { refetchOnMountOrArgChange: true },
  );
  const risingSectors = Array.isArray(risingSectorsRaw?.sectors) ? risingSectorsRaw.sectors : [];
  const { data: recentTrades } = useGetRecentTradesQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: fundFlow } = useGetSectorFundFlowQuery({ limit: 10, date: selectedDateStr }, { refetchOnMountOrArgChange: true });
  const { data: topAttacks } = useGetTopMarketAttacksQuery({ limit: 10, trade_date: selectedDateStr }, { refetchOnMountOrArgChange: true });
  const { data: stockPool } = useGetStockPoolQuery({ trade_date: selectedDateStr }, { refetchOnMountOrArgChange: true });
  const { data: earningEffect } = useGetMarketEarningEffectQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: checklist, isFetching: checklistLoading } = useGetTradeChecklistQuery(selectedDateStr, { refetchOnMountOrArgChange: true });
  const [saveChecklist, { isLoading: saving }] = useUpsertTradeChecklistMutation();

  useEffect(() => {
    if (checklist) {
      setCheckItems({
        market_good: checklist.market_good || false,
        theme_clear: checklist.theme_clear || false,
        stock_breakout: checklist.stock_breakout || false,
        intraday_good: checklist.intraday_good || false,
        position_ok: checklist.position_ok || false,
        stoploss_set: checklist.stoploss_set || false,
        no_emotional: checklist.no_emotional || false,
      });
    }
  }, [checklist]);

  // 切换交易日或合并条数时，重置快照选择，回落到当天最新（完整）窗口
  useEffect(() => {
    setSelectedSnapshot(null);
  }, [selectedDateStr, mergeCount]);

  // 切换交易日时，板块资金流入列表回到第一页
  useEffect(() => {
    setTopSectorPage(1);
  }, [selectedDateStr]);

  const handleCheck = (key) => {
    setCheckItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async () => {
    try {
      await saveChecklist({ date: selectedDateStr, ...checkItems }).unwrap();
      message.success('核对清单已保存');
    } catch {
      message.error('保存失败');
    }
  };

  const checkedCount = Object.values(checkItems).filter(Boolean).length;

  const advancers = breadth?.advancers || 0;
  const decliners = breadth?.decliners || 0;
  const limitUp = breadth?.limit_up || 0;
  const limitDown = breadth?.limit_down || 0;
  const totalStocks = advancers + decliners;
  const upRatio = totalStocks > 0 ? (advancers / totalStocks * 100).toFixed(1) : '--';
  const brokenRate = breadth?.broken_rate ?? 0;
  const brokenLimit = breadth?.broken_limit ?? 0;
  const yesterdayLimitUp = breadth?.yesterday_limit_up ?? 0;
  const limitUpPremium = breadth?.limit_up_premium ?? 0;
  const firstBoardPremium = breadth?.first_board_premium ?? 0;
  const secondBoardPremium = breadth?.second_board_premium ?? 0;
  const thirdBoardPremium = breadth?.third_board_premium ?? 0;
  const highestBoard = breadth?.highest_board ?? 0;
  const board2Count = breadth?.board2_count ?? 0;
  const board3Count = breadth?.board3_count ?? 0;
  const board4Count = breadth?.board4_count ?? 0;
  const board5Count = breadth?.board5_count ?? 0;
  const totalTurnover = breadth?.total_turnover ?? 0;
  const strongestSector = breadth?.strongest_sector || '--';
  const strongestScore = breadth?.strongest_sector_score ?? 0;
  const marketScore = breadth?.market_score ?? 0;
  const emotionStage = breadth?.emotion_stage || '未知';
  const tradingLevel = breadth?.trading_level ?? 0;
  const tradingAdvice = breadth?.trading_advice || '--';
  const turnoverMarks = Array.isArray(intradayTurnover) ? intradayTurnover : [];

  const posAdvice = getPositionAdvice(advancers, decliners);
  const step1Passed = advancers >= 2800;
  const fourKdown = decliners >= 4000;

  const tradingLevelLabel = { 0: '🚫 休息', 1: '⚠️ 谨慎', 2: '✅ 正常', 3: '🔥 积极' }[tradingLevel] || '未知';
  const emotionColor = { '冰点': 'blue', '修复': 'cyan', '发酵': 'orange', '高潮': 'red', '退潮': 'purple' }[emotionStage] || 'default';

  const recentList = Array.isArray(recentTrades) ? recentTrades : [];
  const recentPnls = recentList.slice(0, 10).map((t) => t.total_pnl || 0);
  let consecutiveLoss = 0;
  for (let i = 0; i < recentPnls.length; i++) {
    if (recentPnls[i] < 0) consecutiveLoss++;
    else break;
  }

  const strongSectors = fundFlow?.strong_sectors || [];
  const topSectors = Array.isArray(strongSectors) ? strongSectors : [];
  const topSectorPageSize = 10;
  const pagedTopSectors = topSectors.slice((topSectorPage - 1) * topSectorPageSize, topSectorPage * topSectorPageSize);
  const fundSummary = fundFlow?.summary;

  const attackItems = topAttacks?.attack_list || [];
  const attackList = Array.isArray(attackItems) ? attackItems : [];

  const poolStocks = Array.isArray(stockPool) ? stockPool : [];
  const poolByType = poolStocks.reduce((acc, s) => {
    const t = s.pool_type || 'unknown';
    acc[t] = (acc[t] || 0) + 1;
    return acc;
  }, {});
  const poolTotal = poolStocks.length;
  const watchFocusList = poolStocks.filter((s) => s.is_watch_focus);

  const earningLabel = earningEffect?.sentiment || '--';

  // 涨跌停 / 最高连板 弹窗数据
  const limitStocks = limitStocksData?.stocks || [];
  const boardStocksAll = boardStocksData?.stocks || [];
  const boardLadder = boardStocksAll.filter((s) => (s.board_count || 0) >= 2); // 连板 ≥2 板
  const isBoardMode = limitModal?.mode === 'board';
  const modalStocks = isBoardMode ? boardLadder : limitStocks;
  const modalLoading = isBoardMode ? boardStocksLoading : limitStocksLoading;
  const modalTitle = isBoardMode
    ? `最高连板 · 连板梯队（${boardLadder.length} 只）`
    : `${limitModal?.title || ''}（${limitStocks.length} 只）`;

  return (
    <div style={{ padding: '24px', background: '#0a0a0a', minHeight: '100vh' }}>
      <header style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <Title level={2} style={{ color: '#fff', margin: 0 }}>📋 交易规则作战手册</Title>
          <Text type="secondary">A股主线波段交易体系 — 逐项核对，用纪律替代情绪</Text>
        </div>
        <div style={{ textAlign: 'right' }}>
          <DatePicker
            value={selectedDate}
            onChange={(d) => setSelectedDate(d || dayjs())}
            allowClear={false}
            style={{ background: '#1a1a2e', borderColor: '#30363d', color: '#fff' }}
          />
          {!isToday && (
            <Tag color="warning" style={{ marginLeft: 8 }}>查看历史</Tag>
          )}
        </div>
      </header>

      <Collapse
        accordion
        defaultActiveKey={['step1']}
        expandIcon={({ isActive }) => <CaretRightOutlined rotate={isActive ? 90 : 0} />}
        style={{ background: 'transparent', border: 'none' }}
        ghost
      >
        {/* STEP 1: Market Environment */}
        <Panel
          key="step1"
          header={<StepHeader step={1} title="市场环境判断" icon="🌍" passed={breadth ? step1Passed : null} />}
          style={{ marginBottom: 12, background: '#141414', borderRadius: 10, border: '1px solid #30363d', overflow: 'hidden' }}
        >
          {!breadth ? (
            <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div>
          ) : (
            <>
              {/* Row 1: Core breadth stats */}
              <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                <Col span={4}><StatCard label="上涨家数" value={advancers.toLocaleString()} color="#52c41a" /></Col>
                <Col span={4}><StatCard label="下跌家数" value={decliners.toLocaleString()} color="#ff4d4f" /></Col>
                <Col span={4}><StatCard label="上涨占比" value={upRatio} suffix="%" color={upRatio > 50 ? '#52c41a' : '#ff4d4f'} /></Col>
                <Col span={4}><StatCard label="涨停" value={limitUp} suffix="家" color="#ff7a45" sub={`炸板${brokenLimit}家`} onClick={() => openLimitModal('limit_up', '涨停股')} /></Col>
                <Col span={4}><StatCard label="跌停" value={limitDown} suffix="家" color="#ff4d4f" onClick={() => openLimitModal('limit_down', '跌停股')} /></Col>
                <Col span={4}><StatCard label="炸板率" value={brokenRate.toFixed(1)} suffix="%" color={brokenRate > 30 ? '#ff4d4f' : '#52c41a'} /></Col>
              </Row>

              {/* Row 2: Turnover + Market Health */}
              <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                <Col span={4}><StatCard label="成交额" value={totalTurnover > 0 ? (totalTurnover / 10000).toFixed(2) : '--'} suffix="万亿" color="#1677ff" /></Col>
                <Col span={4}><StatCard label="市场评分" value={marketScore} suffix="/100" color={marketScore >= 60 ? '#52c41a' : marketScore >= 40 ? '#faad14' : '#ff4d4f'} /></Col>
                <Col span={4}>
                  <div style={{ textAlign: 'center', padding: '8px', background: 'rgba(255,255,255,0.04)', borderRadius: 8, height: '100%' }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>情绪阶段</Text>
                    <div><Tag color={emotionColor} style={{ fontSize: 14, marginTop: 4 }}>{emotionStage}</Tag></div>
                  </div>
                </Col>
                <Col span={4}>
                  <div style={{ textAlign: 'center', padding: '8px', background: 'rgba(255,255,255,0.04)', borderRadius: 8, height: '100%' }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>交易建议</Text>
                    <div style={{ marginTop: 4, fontWeight: 600, color: '#fff', fontSize: 12 }}>{tradingLevelLabel}</div>
                  </div>
                </Col>
                <Col span={8}>
                <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '8px 10px', border: '1px solid rgba(255,255,255,0.06)', height: '100%' }}>
                  <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4 }}>最强板块 TOP3</Text>
                  {(topSectorScores && topSectorScores.length > 0) ? topSectorScores.map((s, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                      <span style={{ color: '#c9d1d9', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                        {i + 1}. {s.sector_name}
                      </span>
                      <span style={{ color: '#faad14', fontSize: 11, fontWeight: 600, flexShrink: 0, marginLeft: 4 }}>{s.total_score?.toFixed(1)}</span>
                    </div>
                  )) : <Text type="secondary" style={{ fontSize: 11 }}>{strongestSector !== '--' ? `1. ${strongestSector}` : '暂无数据'}</Text>}
                </div>
              </Col>
              </Row>

              {/* 盘中板块快速上升 TOP5（最新快照 · rank_change 最大 · 附资金异动） */}
              <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '12px 16px', marginBottom: 16, border: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 12, flexWrap: 'wrap' }}>
                  <Text strong style={{ color: '#fff', fontSize: 13 }}>
                    ⚡ 盘中板块快速上升 TOP5（排名上升最快 · 附资金异动）
                  </Text>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <Text type="secondary" style={{ fontSize: 11 }}>合并</Text>
                    <Segmented
                      size="small"
                      value={mergeCount}
                      onChange={setMergeCount}
                      options={[
                        { label: '单条', value: 1 },
                        { label: '2条', value: 2 },
                        { label: '4条', value: 4 },
                        { label: '8条', value: 8 },
                      ]}
                    />
                    <Text type="secondary" style={{ fontSize: 11, marginLeft: 4 }}>{mergeCount > 1 ? '快照窗口' : '快照时间'}</Text>
                    <Select
                      size="small"
                      style={{ minWidth: 130 }}
                      value={effectiveSnapshot || undefined}
                      onChange={setSelectedSnapshot}
                      options={snapshotOptions}
                      placeholder={snapshotOptions.length > 0 ? '选择快照' : '无快照'}
                      disabled={snapshotOptions.length === 0}
                      showSearch
                      optionFilterProp="label"
                    />
                  </div>
                </div>
                {risingSectors.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {risingSectors.map((s, i) => (
                      <div key={s.sector_name || i} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '8px 12px', background: 'rgba(255,255,255,0.02)', borderRadius: 6, border: '1px solid rgba(255,255,255,0.06)' }}>
                        <div style={{ flex: '0 0 240px', minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ color: '#faad14', fontSize: 15, fontWeight: 700, flexShrink: 0 }}>#{i + 1}</span>
                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                            <Text style={{ color: '#fff', fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.sector_name}>{s.sector_name}</Text>
                            <Text type="secondary" style={{ fontSize: 10 }}>
                              评分 {s.total_score?.toFixed(1)}
                              {mergeCount > 1 && s.start_rank > 0 && s.end_rank > 0 ? ` · 第${s.start_rank}→第${s.end_rank}名` : ''}
                            </Text>
                          </div>
                          <Tag color="red" style={{ margin: 0, flexShrink: 0 }}>↑{s.rank_change}位</Tag>
                        </div>
                        <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'flex-start' }}>
                          {s.stocks && s.stocks.length > 0 ? (
                            s.stocks.map((st) => (
                              <span
                                key={st.symbol}
                                title={`${st.symbol} ${st.name} · 爆量${st.vol_ratio.toFixed(2)}倍 · 脉冲${st.surge_count}次 · 单分${st.max_surge_ret.toFixed(2)}%`}
                                style={{
                                  display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1,
                                  padding: '2px 8px', borderRadius: 4, fontSize: 11, cursor: 'default',
                                  background: 'rgba(255,77,79,0.10)', border: '1px solid rgba(255,77,79,0.28)', color: '#ff7875',
                                }}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  {st.name}
                                  <span style={{ fontWeight: 700, color: '#ffa39e' }}>{st.vol_ratio.toFixed(2)}×</span>
                                </span>
                                {st.surge_times && st.surge_times.length > 0 && (
                                  <span style={{ fontSize: 10, color: '#ff9c9c', opacity: 0.9 }}>
                                    ⏱ {st.surge_times.join('、')}
                                  </span>
                                )}
                              </span>
                            ))
                          ) : (
                            <Text type="secondary" style={{ fontSize: 11 }}>无资金异动</Text>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Text type="secondary" style={{ fontSize: 12 }}>暂无数据</Text>
                )}
              </div>

              {/* 分时成交额环比：整点时刻对比上一交易日累计成交额 */}
              <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '12px 16px', marginBottom: 16, border: '1px solid rgba(255,255,255,0.06)' }}>
                <Text strong style={{ color: '#fff', fontSize: 13, display: 'block', marginBottom: 10 }}>
                  ⏱ 分时成交额环比（对比上一交易日同时点累计成交额）
                </Text>
                {turnoverMarks.length > 0 ? (
                  <Row gutter={[12, 8]}>
                    {turnoverMarks.map((m) => {
                      const up = m.change >= 0;
                      return (
                        <Col span={4} key={m.mark}>
                          <div style={{ textAlign: 'center', background: 'rgba(255,255,255,0.04)', borderRadius: 8, padding: '8px 6px', border: '1px solid rgba(255,255,255,0.06)', height: '100%' }}>
                            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>成交额环比 {m.mark}</Text>
                            <div style={{ fontSize: 18, fontWeight: 700, color: up ? '#52c41a' : '#ff4d4f', lineHeight: 1.3 }}>
                              {up ? '+' : ''}{m.change.toFixed(1)}%
                            </div>
                            <Text type="secondary" style={{ fontSize: 10 }}>
                              今 {formatYi(m.today)} · 昨 {formatYi(m.prev)}
                            </Text>
                          </div>
                        </Col>
                      );
                    })}
                  </Row>
                ) : (
                  <Text type="secondary" style={{ fontSize: 12 }}>暂无分时成交数据</Text>
                )}
              </div>

              {/* Row 3: Limit-up chain */}
              <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '12px 16px', marginBottom: 16, border: '1px solid rgba(255,255,255,0.06)' }}>
                <Text strong style={{ color: '#fff', fontSize: 13, display: 'block', marginBottom: 10 }}>📊 涨停梯队</Text>
                <Row gutter={[12, 8]}>
                  <Col span={4}><StatCard label="昨日涨停溢价" value={limitUpPremium > 0 ? `+${limitUpPremium.toFixed(2)}` : limitUpPremium.toFixed(2)} suffix="%" color={limitUpPremium >= 0 ? '#52c41a' : '#ff4d4f'} small /></Col>
                  <Col span={4}><StatCard label="首板溢价" value={firstBoardPremium > 0 ? `+${firstBoardPremium.toFixed(2)}` : firstBoardPremium.toFixed(2)} suffix="%" color={firstBoardPremium >= 0 ? '#52c41a' : '#ff4d4f'} small /></Col>
                  <Col span={4}><StatCard label="二板溢价" value={secondBoardPremium > 0 ? `+${secondBoardPremium.toFixed(2)}` : secondBoardPremium.toFixed(2)} suffix="%" color={secondBoardPremium >= 0 ? '#52c41a' : '#ff4d4f'} small /></Col>
                  <Col span={4}><StatCard label="三板溢价" value={thirdBoardPremium > 0 ? `+${thirdBoardPremium.toFixed(2)}` : thirdBoardPremium.toFixed(2)} suffix="%" color={thirdBoardPremium >= 0 ? '#52c41a' : '#ff4d4f'} small /></Col>
                  <Col span={4}><StatCard label="最高连板" value={highestBoard} suffix="板" color="#ff7a45" small onClick={openBoardModal} /></Col>
                  <Col span={4}>
                    <div style={{ textAlign: 'center', padding: '4px', background: 'rgba(255,255,255,0.04)', borderRadius: 6 }}>
                      <Text type="secondary" style={{ fontSize: 11 }}>板数分布</Text>
                      <div style={{ color: '#c9d1d9', fontSize: 11, marginTop: 2 }}>
                        2板{board2Count} · 3板{board3Count} · 4板{board4Count} · 5板+{board5Count}
                      </div>
                    </div>
                  </Col>
                </Row>
              </div>

              {/* AI Advice + Position */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
                <Text strong style={{ color: '#fff' }}>自动判定：</Text>
                <MarketPhaseBadge advancers={advancers} decliners={decliners} limitUp={limitUp} limitDown={limitDown} />
                <Text strong style={{ color: '#fff' }}>建议仓位：</Text>
                <Text style={{ color: posAdvice.color, fontSize: 18, fontWeight: 700 }}>{posAdvice.range}</Text>
                <Tag color={posAdvice.color === '#52c41a' ? 'success' : posAdvice.color === '#ff4d4f' ? 'error' : 'warning'}>
                  {posAdvice.label}
                </Tag>
                {tradingAdvice !== '--' && (
                  <Tag color="processing" style={{ fontSize: 12, maxWidth: 300 }}>{tradingAdvice}</Tag>
                )}
              </div>

              <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '12px 16px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <Text strong style={{ color: '#fff', fontSize: 13 }}>规则对照：</Text>
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {advancers >= 2800 ? <CheckCircleOutlined style={{ color: '#52c41a' }} /> : <CloseCircleOutlined style={{ color: '#ff4d4f' }} />}
                    <Text style={{ color: advancers >= 2800 ? '#52c41a' : '#ff4d4f' }}>
                      {advancers >= 2800 ? '✅ 至少2800家上涨 → 允许积极做多' : `❌ 不足2800家上涨（当前${advancers}家）→ 谨慎操作`}
                    </Text>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {fourKdown ? <WarningOutlined style={{ color: '#ff4d4f' }} /> : <CheckCircleOutlined style={{ color: '#52c41a' }} />}
                    <Text style={{ color: fourKdown ? '#ff4d4f' : '#52c41a' }}>
                      {fourKdown ? '❌ 4000家下跌 → 禁止重仓，清仓警告！' : '✅ 未触发4000家下跌警报'}
                    </Text>
                  </div>
                </div>
              </div>
            </>
          )}
        </Panel>

        {/* STEP 2: Main Theme */}
        <Panel
          key="step2"
          header={<StepHeader step={2} title="主线题材确认" icon="🎯" />}
          style={{ marginBottom: 12, background: '#141414', borderRadius: 10, border: '1px solid #30363d', overflow: 'hidden' }}
        >
          <Row gutter={[16, 16]}>
            <Col span={12}>
              <Text strong style={{ color: '#fff', display: 'block', marginBottom: 8 }}>
                <FundOutlined /> 板块资金流入 TOP10
              </Text>
              {topSectors.length > 0 ? (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {pagedTopSectors.map((s, i) => (
                      <div key={s.sector_name || i} style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '8px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: 6, border: '1px solid rgba(255,255,255,0.06)',
                      }}>
                        <span>
                          <Text style={{ color: '#8b949e', fontSize: 14, marginRight: 8 }}>#{(topSectorPage - 1) * topSectorPageSize + i + 1}</Text>
                          <Text style={{ color: '#fff' }}>{s.sector_name || s.name || '--'}</Text>
                        </span>
                        <Text style={{ color: s.total_net_inflow > 0 ? '#52c41a' : '#ff4d4f', fontWeight: 600 }}>
                          {s.total_net_inflow > 0 ? '+' : ''}{s.total_net_inflow.toFixed(2)}亿
                        </Text>
                      </div>
                    ))}
                  </div>
                  {topSectors.length > topSectorPageSize && (
                    <Pagination
                      size="small"
                      current={topSectorPage}
                      pageSize={topSectorPageSize}
                      total={topSectors.length}
                      onChange={setTopSectorPage}
                      showSizeChanger={false}
                      style={{ marginTop: 10, textAlign: 'right' }}
                    />
                  )}
                </>
              ) : (
                <Text type="secondary">暂无数据</Text>
              )}
            </Col>
            <Col span={12}>
              <Text strong style={{ color: '#fff', display: 'block', marginBottom: 8 }}>
                <AimOutlined /> 市场进攻方向
              </Text>
              {attackList.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {attackList.slice(0, 10).map((a, i) => (
                    <div key={a.sector_name || i} style={{
                      display: 'flex', justifyContent: 'space-between', padding: '8px 12px',
                      background: 'rgba(255,255,255,0.03)', borderRadius: 6, border: '1px solid rgba(255,255,255,0.06)',
                    }}>
                      <Text style={{ color: '#fff' }}>{a.sector_name || a.name || '--'}</Text>
                      <span>
                        <Tag color={a.trend === '主升' ? 'red' : a.trend === '退潮' ? 'blue' : 'default'} style={{ fontSize: 11 }}>{a.trend || '--'}</Tag>
                        <Text style={{ color: '#8b949e', fontSize: 12 }}>力度 {a.attack_score?.toFixed(0) || 0}</Text>
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <Text type="secondary">暂无数据</Text>
              )}
            </Col>
          </Row>
          <div style={{ marginTop: 12, background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '12px 16px', border: '1px solid rgba(255,255,255,0.06)' }}>
            <Text strong style={{ color: '#fff', fontSize: 13 }}>手册规则：</Text>
            <ul style={{ color: '#8b949e', margin: '8px 0 0', paddingLeft: 20, fontSize: 13 }}>
              <li>是否市场主线？是否有资金持续流入？</li>
              <li>是否板块联动？龙头是否继续加强？</li>
              <li>赚钱效应：{earningLabel}</li>
            </ul>
          </div>
        </Panel>

        {/* STEP 3: Stock Selection */}
        <Panel
          key="step3"
          header={<StepHeader step={3} title="个股结构检查" icon="🔍" />}
          style={{ marginBottom: 12, background: '#141414', borderRadius: 10, border: '1px solid #30363d', overflow: 'hidden' }}
        >
          <Row gutter={[12, 12]}>
            {[
              { title: '① 放量长上影线', desc: '有资金进攻但分歧 → 次日承接确认 → 反包机会', color: '#ff7a45' },
              { title: '② 一进二', desc: '情绪加强 → 资金认可 → 容易成小龙头', color: '#1677ff' },
              { title: '③ 横盘突破', desc: '长时间筹码交换 → 突破后易加速', color: '#a0d911' },
              { title: '④ 涨停突破前高', desc: '套牢盘消化 → 资金态度明确 → 主升', color: '#faad14' },
            ].map((item) => (
              <Col span={12} key={item.title}>
                <div style={{ padding: '12px 16px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, border: `1px solid ${item.color}33` }}>
                  <Text strong style={{ color: item.color, fontSize: 14 }}>{item.title}</Text>
                  <Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 12 }}>{item.desc}</Text>
                </div>
              </Col>
            ))}
          </Row>
          <Text type="secondary" style={{ display: 'block', marginTop: 12, fontSize: 12 }}>
            核心逻辑：只做 <Text style={{ color: '#faad14' }}>主线 + 放量 + 突破 + 资金承接</Text>，前往 <a href="/stock-pool" style={{ color: '#1677ff' }}>股票池作战中心</a> 筛选标的
          </Text>
          {selectedDateStr && (
            <div style={{ marginTop: 12, background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '12px 16px', border: '1px solid rgba(255,255,255,0.06)' }}>
              <Text strong style={{ color: '#fff', fontSize: 13 }}>
                {selectedDateStr} 当日股票池 · 共 {poolTotal} 只
              </Text>
              <div style={{ marginTop: 8, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {Object.entries(poolByType).map(([type, count]) => (
                  <Tag key={type} color={type === 'short' ? '#1677ff' : type === 'long' ? '#52c41a' : type === 'watch' ? '#faad14' : 'default'}>
                    {type === 'short' ? '短线' : type === 'long' ? '长线' : type === 'watch' ? '观察' : type}：{count}只
                  </Tag>
                ))}
              </div>
              {watchFocusList.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    重点关注：{watchFocusList.slice(0, 5).map((s) => s.symbol).join('、')}
                    {watchFocusList.length > 5 ? ` 等${watchFocusList.length}只` : ''}
                  </Text>
                </div>
              )}
            </div>
          )}
        </Panel>

        {/* STEP 4: Entry & Exit */}
        <Panel
          key="step4"
          header={<StepHeader step={4} title="分时/买卖确认" icon="⏱️" />}
          style={{ marginBottom: 12, background: '#141414', borderRadius: 10, border: '1px solid #30363d', overflow: 'hidden' }}
        >
          <Row gutter={[16, 16]}>
            <Col span={12}>
              <div style={{ padding: '12px 16px', background: 'rgba(82,196,26,0.06)', borderRadius: 8, border: '1px solid rgba(82,196,26,0.2)' }}>
                <Text strong style={{ color: '#52c41a', fontSize: 14 }}>买入规则</Text>
                <ul style={{ color: '#c9d1d9', margin: '8px 0 0', paddingLeft: 18, fontSize: 12, lineHeight: 2 }}>
                  <li>不追高，只买<Text style={{ color: '#faad14' }}>放量后的回踩确认</Text></li>
                  <li>早盘 10:40 前：观察高开低走/资金承接/放量突破</li>
                  <li>午后 2:40 后：观察尾盘资金态度/抢筹/回流</li>
                  <li>核心买点：<Text strong style={{ color: '#52c41a' }}>放量突破 → 回踩 → 再次放量</Text></li>
                </ul>
              </div>
            </Col>
            <Col span={12}>
              <div style={{ padding: '12px 16px', background: 'rgba(255,77,79,0.06)', borderRadius: 8, border: '1px solid rgba(255,77,79,0.2)' }}>
                <Text strong style={{ color: '#ff4d4f', fontSize: 14 }}>卖出规则</Text>
                <ul style={{ color: '#c9d1d9', margin: '8px 0 0', paddingLeft: 18, fontSize: 12, lineHeight: 2 }}>
                  <li><Text strong style={{ color: '#ff4d4f' }}>跌破买入逻辑 → 立即卖出</Text></li>
                  <li>放量滞涨：抛压增大，资金分歧</li>
                  <li>上冲不过均价线：承接减弱</li>
                  <li>跌破开盘价：情绪转弱</li>
                </ul>
              </div>
            </Col>
          </Row>
        </Panel>

        {/* STEP 5: Position & Risk */}
        <Panel
          key="step5"
          header={<StepHeader step={5} title="仓位与风控" icon="🛡️" passed={fourKdown ? false : null} />}
          style={{ marginBottom: 12, background: '#141414', borderRadius: 10, border: '1px solid #30363d', overflow: 'hidden' }}
        >
          <Row gutter={[16, 16]}>
            <Col span={8}>
              <StatCard label="当前市场阶段" value={posAdvice.range} color={posAdvice.color} sub={posAdvice.label} />
            </Col>
            <Col span={8}>
              <StatCard
                label="连续亏损天数"
                value={consecutiveLoss}
                suffix="天"
                color={consecutiveLoss >= 3 ? '#ff4d4f' : consecutiveLoss >= 2 ? '#faad14' : '#52c41a'}
              />
            </Col>
            <Col span={8}>
              <StatCard
                label="4000家下跌"
                value={fourKdown ? '已触发' : '未触发'}
                color={fourKdown ? '#ff4d4f' : '#52c41a'}
              />
            </Col>
          </Row>
          <div style={{ marginTop: 12, background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '12px 16px', border: '1px solid rgba(255,255,255,0.06)' }}>
            <Text strong style={{ color: '#fff', fontSize: 13 }}>风控规则：</Text>
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {consecutiveLoss >= 3 ? <WarningOutlined style={{ color: '#ff4d4f' }} /> : <CheckCircleOutlined style={{ color: '#52c41a' }} />}
                <Text style={{ color: consecutiveLoss >= 3 ? '#ff4d4f' : '#8b949e' }}>
                  {consecutiveLoss >= 3 ? '❌ 连续3天亏损 → 强制空仓，停止交易，重新复盘' :
                   consecutiveLoss >= 2 ? '⚠️ 连续2天亏损 → 降低仓位，减少交易频率' :
                   '✅ 未触发连续亏损保护'}
                </Text>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {fourKdown ? <WarningOutlined style={{ color: '#ff4d4f' }} /> : <CheckCircleOutlined style={{ color: '#52c41a' }} />}
                <Text style={{ color: fourKdown ? '#ff4d4f' : '#8b949e' }}>
                  {fourKdown ? '❌ 系统性风险 → 清仓，禁止抄底' : '✅ 未触发系统性风险警报'}
                </Text>
              </div>
            </div>
          </div>
        </Panel>
      </Collapse>

      {/* Daily Checklist */}
      <Card
        style={{
          marginTop: 16, background: '#141414', border: '1px solid #30363d', borderRadius: 10,
        }}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FireOutlined style={{ color: '#faad14' }} />
            <Text strong style={{ color: '#fff', fontSize: 15 }}>📝 今日交易核对清单</Text>
            <Tag>{checkedCount}/7 项已确认</Tag>
          </div>
        }
        extra={isToday ? (
          <Button
            type="primary" icon={<SaveOutlined />} loading={saving}
            onClick={handleSave}
            style={{ background: 'linear-gradient(135deg, #1677ff, #722ed1)', border: 'none' }}
          >
            保存核对记录
          </Button>
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>仅在当天可编辑核对清单</Text>
        )}
      >
        {checklistLoading ? (
          <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div>
        ) : (
          <>
            <Progress percent={Math.round((checkedCount / 7) * 100)} showInfo={false} strokeColor={checkedCount === 7 ? '#52c41a' : '#faad14'} />
            <Row gutter={[16, 12]} style={{ marginTop: 16 }}>
              {[
                { key: 'market_good', label: '市场环境良好', desc: '上涨家数≥2800，非退潮期' },
                { key: 'theme_clear', label: '主线题材明确', desc: '有明确的主线板块，资金持续流入' },
                { key: 'stock_breakout', label: '个股放量突破', desc: '符合四种选股形态之一' },
                { key: 'intraday_good', label: '分时承接良好', desc: '站稳均价线，量能配合，回踩不破' },
                { key: 'position_ok', label: '仓位合理', desc: `当前建议仓位 ${posAdvice.range}` },
                { key: 'stoploss_set', label: '止损明确', desc: '买入逻辑已明确，止损位已设定' },
                { key: 'no_emotional', label: '没有情绪化交易', desc: '不临时起意，不盘中冲动追高' },
              ].map((item) => (
                <Col span={24} key={item.key}>
                  <div
                    onClick={() => isToday && handleCheck(item.key)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '10px 16px', borderRadius: 8, cursor: isToday ? 'pointer' : 'default',
                      background: checkItems[item.key] ? 'rgba(82,196,26,0.08)' : 'rgba(255,255,255,0.02)',
                      border: checkItems[item.key] ? '1px solid rgba(82,196,26,0.25)' : '1px solid rgba(255,255,255,0.06)',
                      transition: 'all 0.2s',
                    }}
                  >
                    <Checkbox checked={checkItems[item.key]} onChange={() => handleCheck(item.key)} />
                    <div>
                      <Text strong style={{ color: checkItems[item.key] ? '#52c41a' : '#fff', fontSize: 14 }}>
                        {item.label}
                      </Text>
                      <Text type="secondary" style={{ display: 'block', fontSize: 11 }}>{item.desc}</Text>
                    </div>
                  </div>
                </Col>
              ))}
            </Row>
          </>
        )}
      </Card>

      {/* Quick Reference */}
      <Card
        style={{
          marginTop: 16, background: '#141414', border: '1px solid #30363d', borderRadius: 10,
        }}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ThunderboltOutlined style={{ color: '#1677ff' }} />
            <Text strong style={{ color: '#fff', fontSize: 15 }}>📖 规则速查</Text>
          </div>
        }
      >
        <Collapse ghost size="small" style={{ background: 'transparent' }}>
          <Panel key="buy" header={<Text style={{ color: '#52c41a' }}>买入系统摘要</Text>}>
            <ul style={{ color: '#8b949e', fontSize: 13, lineHeight: 2 }}>
              <li>不追高，只买放量后的回踩确认</li>
              <li>固定买点时间：早盘 10:40 前 / 午后 2:40 后</li>
              <li>分时确认：量能放大、站稳均价线、回踩不破</li>
              <li>核心买点：放量突破 → 回踩 → 再次放量</li>
            </ul>
          </Panel>
          <Panel key="sell" header={<Text style={{ color: '#ff4d4f' }}>卖出系统摘要</Text>}>
            <ul style={{ color: '#8b949e', fontSize: 13, lineHeight: 2 }}>
              <li>止损：跌破买入逻辑立即卖出（非固定亏损止损）</li>
              <li>止盈信号：放量滞涨、上冲不过均价线、跌破开盘价</li>
            </ul>
          </Panel>
          <Panel key="position" header={<Text style={{ color: '#faad14' }}>仓位规则</Text>}>
            <ul style={{ color: '#8b949e', fontSize: 13, lineHeight: 2 }}>
              <li>资金分成 5 份或 10 份，禁止单票重仓</li>
              <li>主升期 60%-100% | 震荡期 30%-50% | 退潮期 0%-20%</li>
              <li>连续2天亏损 → 降低仓位；连续3天 → 强制空仓</li>
            </ul>
          </Panel>
          <Panel key="risk" header={<Text style={{ color: '#ff7a45' }}>风控规则</Text>}>
            <ul style={{ color: '#8b949e', fontSize: 13, lineHeight: 2 }}>
              <li>单笔风险可控，市场风险优先处理</li>
              <li>4000家下跌 → 清仓，禁止抄底</li>
              <li>违规惩罚：停止交易、减仓、转出部分资金</li>
            </ul>
          </Panel>
        </Collapse>
      </Card>

      {/* 涨跌停 / 最高连板 明细弹窗 */}
      <Modal
        title={modalTitle}
        open={!!limitModal}
        onCancel={closeLimitModal}
        footer={null}
        width={isBoardMode ? 680 : 560}
      >
        {modalLoading && <Spin style={{ display: 'block', margin: '20px auto' }} />}
        {!modalLoading && modalStocks.length > 0 && (
          <Table
            dataSource={modalStocks}
            rowKey="symbol"
            size="small"
            scroll={{ y: 420 }}
            pagination={false}
            columns={[
              { title: '股票', dataIndex: 'stock_name', key: 'stock_name', width: 120 },
              { title: '代码', dataIndex: 'symbol', key: 'symbol', width: 100, render: (s) => <span style={{ color: '#58a6ff' }}>{s}</span> },
              ...(isBoardMode ? [{
                title: '连板', dataIndex: 'board_count', key: 'board_count', width: 70, align: 'center',
                sorter: (a, b) => (a.board_count || 0) - (b.board_count || 0),
                defaultSortOrder: 'descend',
                render: (v) => <Tag color="red" style={{ margin: 0 }}>{v}板</Tag>,
              }] : []),
              { title: '收盘', dataIndex: 'close', key: 'close', width: 80, align: 'right', render: (v) => v?.toFixed(2) },
              { title: '涨跌幅', dataIndex: 'pct_chg', key: 'pct_chg', width: 90, align: 'right', sorter: (a, b) => a.pct_chg - b.pct_chg, render: (v) => <span style={{ color: v >= 0 ? '#e84749' : '#3f8600', fontWeight: 600 }}>{v >= 0 ? '+' : ''}{v?.toFixed(2)}%</span> },
            ]}
          />
        )}
        {!modalLoading && modalStocks.length === 0 && (
          <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        )}
      </Modal>
    </div>
  );
};

export default TradePlaybook;
