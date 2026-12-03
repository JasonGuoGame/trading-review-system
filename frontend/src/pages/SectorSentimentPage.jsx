import {
  CheckCircleOutlined,
  DashboardOutlined,
  DoubleLeftOutlined,
  DoubleRightOutlined,
  ExperimentOutlined,
  EyeOutlined,
  FallOutlined,
  FireOutlined,
  QuestionCircleOutlined,
  RiseOutlined,
  RocketOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import {
  Alert,
  AutoComplete,
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Input, Modal,
  Progress,
  Radio,
  Row,
  Select,
  Spin,
  Statistic,
  Switch,
  Table,
  Tag,
  Tooltip,
} from 'antd'
import dayjs from 'dayjs'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Tooltip as ReTooltip,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  XAxis, YAxis,
} from 'recharts'
import {
  useGetAmountRatioDriftQuery,
  useGetClimbingSectorsQuery,
  useGetConcentrationQuery,
  useGetConsistentStrengthQuery,
  useGetIceRecoveryQuery,
  useGetNewFacesQuery,
  useGetSectorDivergenceQuery,
  useGetSectorNamesQuery,
  useGetSectorSentimentLatestDateQuery,
  useGetTopFallingSectorsQuery,
  useGetTopRisingSectorsQuery,
  useGetTopSectorsQuery,
  useLazyGetIntradayDriftQuery,
  useLazyGetNewHighStocksQuery,
  useLazyGetSectorDriftQuery,
} from '../app/api'

// ============================================================
// Constants
// ============================================================

const DIVERGENCE_CONFIG = {
  healthy: {
    color: '#52c41a',
    bg: 'rgba(82,196,26,0.08)',
    border: 'rgba(82,196,26,0.25)',
    label: '健康·普涨共振',
    icon: <CheckCircleOutlined />,
    advice: '市场情绪健康，权重与个股合力向上，适合积极操作。',
  },
  fake_prosperity: {
    color: '#ff4d4f',
    bg: 'rgba(255,77,79,0.08)',
    border: 'rgba(255,77,79,0.35)',
    label: '⚠️ 虚假繁荣·高位分化',
    icon: <WarningOutlined />,
    advice: '危险！权重拉指数，个股大面积亏损——"赚指数不赚钱"。建议仓位减半，警惕高位分化。',
  },
  undercurrent: {
    color: '#1677ff',
    bg: 'rgba(22,119,255,0.08)',
    border: 'rgba(22,119,255,0.25)',
    label: '暗流涌动·个股回暖',
    icon: <ExperimentOutlined />,
    advice: '指数被权重拖累走弱，但多数个股已率先止跌回升——暗流涌动，可关注抄底机会。',
  },
  weak: {
    color: '#8c8c8c',
    bg: 'rgba(140,140,140,0.06)',
    border: 'rgba(140,140,140,0.2)',
    label: '双弱·观望等待',
    icon: <QuestionCircleOutlined />,
    advice: '大盘和行业均处于弱势区域，建议观望为主，等待信号明朗。',
  },
}

const FLAME_STYLE = { color: '#fa8c16', fontSize: 14, marginLeft: 2 }
const GOLD_STYLE = { color: '#faad14', fontSize: 14 }

// ============================================================
// Sub-components
// ============================================================

// ------ 背离信号 (Top) ------

function DivergencePanel({ divergence }) {
  const { trend = [], latest_status: latest, warning = 'healthy' } = divergence || {}
  const cfg = DIVERGENCE_CONFIG[warning] || DIVERGENCE_CONFIG.healthy

  if (!latest) {
    return <Empty description="暂无背离信号数据" />
  }

  const broadVal = Math.round(latest.broad_avg_rate)
  const industryVal = Math.round(latest.industry_avg_rate)

  return (
    <div>
      {/* Gauge area + Status indicator */}
      <Row gutter={[24, 16]} align="middle">
        <Col xs={24} md={10}>
          <div style={{
            background: cfg.bg,
            border: `1px solid ${cfg.border}`,
            borderRadius: 12,
            padding: '20px 16px',
            textAlign: 'center',
          }}>
            {/* Dual gauge visual */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: 48, marginBottom: 16 }}>
              {/* Broad needle */}
              <div style={{ textAlign: 'center' }}>
                <div style={{
                  width: 90, height: 90, borderRadius: '50%',
                  background: `conic-gradient(#1677ff 0deg ${broadVal * 3.6}deg, #1f1f1f ${broadVal * 3.6}deg 360deg)`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 8px',
                }}>
                  <div style={{
                    width: 60, height: 60, borderRadius: '50%',
                    background: '#0d0d0d',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexDirection: 'column',
                  }}>
                    <span style={{ fontSize: 18, fontWeight: 700, color: '#1677ff' }}>{broadVal}%</span>
                  </div>
                </div>
                <Tag color="blue">大盘宽基</Tag>
              </div>

              {/* Industry needle */}
              <div style={{ textAlign: 'center' }}>
                <div style={{
                  width: 90, height: 90, borderRadius: '50%',
                  background: `conic-gradient(#fa8c16 0deg ${industryVal * 3.6}deg, #1f1f1f ${industryVal * 3.6}deg 360deg)`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 8px',
                }}>
                  <div style={{
                    width: 60, height: 60, borderRadius: '50%',
                    background: '#0d0d0d',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexDirection: 'column',
                  }}>
                    <span style={{ fontSize: 18, fontWeight: 700, color: '#fa8c16' }}>{industryVal}%</span>
                  </div>
                </div>
                <Tag color="orange">行业板块</Tag>
              </div>
            </div>

            {/* Status light */}
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '6px 16px', borderRadius: 20,
              background: cfg.bg, border: `1px solid ${cfg.border}`,
            }}>
              <span style={{ color: cfg.color, fontSize: 18 }}>{cfg.icon}</span>
              <span style={{ color: cfg.color, fontWeight: 600, fontSize: 14 }}>{cfg.label}</span>
            </div>
          </div>
        </Col>

        <Col xs={24} md={14}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Statistic
              title="今日红盘热度"
              value={Math.round(latest.market_heat_pct)}
              suffix="%"
              valueStyle={{ color: latest.market_heat_pct >= 50 ? '#52c41a' : '#ff4d4f' }}
              prefix={<FireOutlined />}
            />
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              <span style={{ color: '#8c8c8c' }}>
                沸腾板块 <b style={{ color: '#fff' }}>{latest.hot_sectors_count}</b> / {latest.total_sectors}
              </span>
            </div>
          </div>
        </Col>
      </Row>

      {/* Warning alert for red divergence */}
      {warning === 'fake_prosperity' && (
        <Alert
          type="error"
          showIcon
          icon={<WarningOutlined />}
          message="⚠️ 红色背离警报"
          description={cfg.advice}
          style={{ marginTop: 16 }}
          banner
        />
      )}
      {warning === 'undercurrent' && (
        <Alert
          type="info"
          showIcon
          icon={<ExperimentOutlined />}
          message="🔵 暗流涌动信号"
          description={cfg.advice}
          style={{ marginTop: 16 }}
          banner
        />
      )}

      {/* Trend line chart */}
      {trend.length > 1 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ color: '#8c8c8c', fontSize: 12, marginBottom: 8 }}>
            📈 近20日背离趋势（蓝=宽基 · 橙=行业）
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" />
              <XAxis
                dataKey="trade_date"
                tick={{ fill: '#8c8c8c', fontSize: 11 }}
                tickFormatter={(v) => dayjs(v).format('MM/DD')}
              />
              <YAxis domain={[0, 100]} tick={{ fill: '#8c8c8c', fontSize: 11 }} />
              <ReTooltip
                contentStyle={{ background: '#141414', border: '1px solid #333', borderRadius: 8 }}
                labelFormatter={(v) => dayjs(v).format('YYYY-MM-DD')}
              />
              <ReferenceLine y={50} stroke="#434343" strokeDasharray="5 5" />
              <Line type="monotone" dataKey="broad_avg_rate" stroke="#1677ff" strokeWidth={2} dot={false} name="宽基均值" />
              <Line type="monotone" dataKey="industry_avg_rate" stroke="#fa8c16" strokeWidth={2} dot={false} name="行业均值" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

// ------ 连强信号 (Left) ------

function ConsistentStrengthPanel({ scores = [], breadths = [], tradeDate }) {
  const [triggerNewHigh, { data: newHighData, isFetching: newHighLoading }] = useLazyGetNewHighStocksQuery()
  const [newHighModal, setNewHighModal] = useState(null)
  const [showRecentRanks, setShowRecentRanks] = useState(false)
  const [breadthCollapsed, setBreadthCollapsed] = useState(false)
  const [driftTarget, setDriftTarget] = useState(null)

  if (scores.length === 0 && breadths.length === 0) {
    return <Empty description="暂无连续走强板块" />
  }

  const handleHighClick = (sectorName, title) => {
    setNewHighModal({ sector_name: sectorName, title })
    triggerNewHigh({ sector_name: sectorName, trade_date: tradeDate })
  }

  // Build table columns
  const columns = [
    {
      title: '板块',
      dataIndex: 'sector_name',
      key: 'sector_name',
      sorter: (a, b) => a.sector_name.localeCompare(b.sector_name, 'zh'),
      render: (name, record) => (
        <span>
          {record.is_new && (
            <Tag color="green" style={{ fontSize: 10, marginRight: 4, padding: '0 4px', lineHeight: '16px' }}>NEW</Tag>
          )}
          <DriftLink onClick={() => setDriftTarget({ sector_name: record.sector_name, source: record.source })}>{name}</DriftLink>
        </span>
      ),
    },
    {
      title: '强天数',
      dataIndex: 'strong_days',
      key: 'strong_days',
      width: 72,
      align: 'center',
      sorter: (a, b) => a.strong_days - b.strong_days,
      render: (d) => <b style={{ color: d >= 5 ? '#faad14' : '#fa8c16' }}>{d}天</b>,
    },
    {
      title: '30日出现',
      dataIndex: 'leader_count_30d',
      key: 'leader_count_30d',
      width: 74,
      align: 'center',
      sorter: (a, b) => (a.leader_count_30d || 0) - (b.leader_count_30d || 0),
      render: (v) => {
        const c = v || 0
        return <span style={{ color: c >= 20 ? '#faad14' : c >= 10 ? '#c9d1d9' : '#8c8c8c', fontWeight: c >= 15 ? 600 : 400 }}>{c}次</span>
      },
    },
    ...(showRecentRanks ? [{
      title: '近7日排名阶梯',
      dataIndex: 'recent_ranks',
      key: 'recent_ranks',
      width: 252,
      sorter: (a, b) => {
        const lastA = a.recent_ranks?.[a.recent_ranks.length - 1] ?? 999
        const lastB = b.recent_ranks?.[b.recent_ranks.length - 1] ?? 999
        return lastA - lastB
      },
      render: (ranks) => (
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          {[...Array(7)].map((_, i) => {
            const r = (ranks && ranks[i]) || null
            const inTop15 = r !== null && r <= 15
            return (
              <Tooltip key={i} title={r !== null ? `排名 ${r}` : '无数据'}>
                <div style={{
                  width: 26, height: 26, borderRadius: 4,
                  background: inTop15
                    ? (i >= 5 ? '#faad14' : '#fa541c')
                    : '#1f1f1f',
                  border: inTop15 ? '1px solid #fa8c16' : '1px solid #333',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, color: inTop15 ? '#fff' : '#8c8c8c',
                  transition: 'all 0.3s',
                }}>
                  {r !== null ? r : '-'}
                </div>
              </Tooltip>
            )
          })}
          <span style={{ fontSize: 10, color: '#8c8c8c', marginLeft: 4 }}>旧→新</span>
        </div>
      ),
    }] : []),
    {
      title: '20日新高',
      dataIndex: 'high_20d_count',
      key: 'high_20d_count',
      width: 80,
      align: 'center',
      sorter: (a, b) => a.high_20d_count - b.high_20d_count,
      render: (v, record) => {
        const canClick = v > 0
        const prev = record.high_20d_prev ?? 0
        const arrow = v > prev ? " ↑" : v < prev ? " ↓" : ""
        const arrowColor = v > prev ? "#e84749" : v < prev ? "#3f8600" : "#8c8c8c"
        return (
          <span
            onClick={canClick ? () => handleHighClick(record.sector_name, `${record.sector_name} · 20日新高`) : undefined}
            style={{ color: '#c9d1d9', fontWeight: canClick ? 600 : 400, cursor: canClick ? 'pointer' : 'default', textDecoration: canClick ? 'underline' : 'none' }}>
            {v || 0}
            <Tooltip title={arrow ? `上一交易日: ${prev}` : null}><span style={{ color: arrowColor, fontSize: 10 }}>{arrow}</span></Tooltip>
          </span>
        )
      },
    },
    {
      title: '60日新高',
      dataIndex: 'high_60d_count',
      key: 'high_60d_count',
      width: 80,
      align: 'center',
      sorter: (a, b) => a.high_60d_count - b.high_60d_count,
      render: (v, record) => {
        const canClick = v > 0
        const prev = record.high_60d_prev ?? 0
        const arrow = v > prev ? " ↑" : v < prev ? " ↓" : ""
        const arrowColor = v > prev ? "#e84749" : v < prev ? "#3f8600" : "#8c8c8c"
        return (
          <span
            onClick={canClick ? () => handleHighClick(record.sector_name, `${record.sector_name} · 60日新高`) : undefined}
            style={{ color: '#c9d1d9', fontWeight: canClick ? 600 : 400, cursor: canClick ? 'pointer' : 'default', textDecoration: canClick ? 'underline' : 'none' }}>
            {v || 0}
            <Tooltip title={arrow ? `上一交易日: ${prev}` : null}><span style={{ color: arrowColor, fontSize: 10 }}>{arrow}</span></Tooltip>
          </span>
        )
      },
    },
    {
      title: '250日新高',
      dataIndex: 'high_250d_count',
      key: 'high_250d_count',
      width: 86,
      align: 'center',
      sorter: (a, b) => a.high_250d_count - b.high_250d_count,
      render: (v, record) => {
        const canClick = v > 0
        const prev = record.high_250d_prev ?? 0
        const arrow = v > prev ? " ↑" : v < prev ? " ↓" : ""
        const arrowColor = v > prev ? "#e84749" : v < prev ? "#3f8600" : "#8c8c8c"
        return (
          <span
            onClick={canClick ? () => handleHighClick(record.sector_name, `${record.sector_name} · 250日新高`) : undefined}
            style={{ color: '#c9d1d9', fontWeight: canClick ? 600 : 400, cursor: canClick ? 'pointer' : 'default', textDecoration: canClick ? 'underline' : 'none' }}>
            {v || 0}
            <Tooltip title={arrow ? `上一交易日: ${prev}` : null}><span style={{ color: arrowColor, fontSize: 10 }}>{arrow}</span></Tooltip>
          </span>
        )
      },
    },
  ]

  const top3Colors = ['#5c3d00', '#1a3a5c', '#4a1a2e'] // gold, blue, rose — distinct on dark bg

  const renderTable = (data) => {
    // Top-3 20日新高 values (descending, unique) for row highlighting
    const top3Vals20d = [...new Set(data.map((d) => d.high_20d_count || 0))].sort((a, b) => b - a).slice(0, 3)
    return (
      <Table
        dataSource={data}
        columns={columns}
        rowKey={(record) => record.sector_name}
        size="small"
        pagination={false}
        locale={{ emptyText: '暂无连续走强板块' }}
        onRow={(record) => {
          const v = record.high_20d_count || 0
          const rank = top3Vals20d.indexOf(v)
          if (v > 0 && rank >= 0) {
            return { style: { backgroundColor: top3Colors[rank] } }
          }
          return {}
        }}
      />
    )
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <Switch size="small" checked={showRecentRanks} onChange={setShowRecentRanks} />
        <span style={{ fontSize: 12, color: '#8c8c8c' }}>近7日排名阶梯</span>
      </div>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={breadthCollapsed ? 23 : 12}>
          <div style={{ fontSize: 12, color: '#b37feb', marginBottom: 6, fontWeight: 600 }}>
            📊 评分排名 · stk_sector_scores
          </div>
          {scores.length > 0 ? renderTable(scores) : <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
        </Col>
        {breadthCollapsed ? (
          <Col xs={24} lg={1}>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: 24, height: '100%', borderLeft: '1px solid #21262d' }}>
              <Button
                type="text"
                size="small"
                icon={<DoubleLeftOutlined />}
                onClick={() => setBreadthCollapsed(false)}
                title="展开宽度排名"
                style={{ color: '#1677ff' }}
              />
            </div>
          </Col>
        ) : (
          <Col xs={24} lg={12}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <div style={{ fontSize: 12, color: '#1677ff', fontWeight: 600 }}>
                📈 宽度排名 · stk_sector_breadths
              </div>
              <Button
                type="text"
                size="small"
                icon={<DoubleRightOutlined />}
                onClick={() => setBreadthCollapsed(true)}
                title="向右收起宽度排名"
                style={{ color: '#8c8c8c' }}
              />
            </div>
            {breadths.length > 0 ? renderTable(breadths) : <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
          </Col>
        )}
      </Row>
      <IntradayDriftModal
        sectorName={driftTarget?.sector_name}
        source={driftTarget?.source}
        tradeDate={tradeDate}
        onClose={() => setDriftTarget(null)}
      />
      <Modal
        title={newHighModal?.title || '新高股票'}
        open={!!newHighModal}
        onCancel={() => setNewHighModal(null)}
        footer={null}
        width={560}
      >
        {newHighLoading && <Spin style={{ display: 'block', margin: '20px auto' }} />}
        {newHighData?.stocks && newHighData.stocks.length > 0 && (
          <Table
            dataSource={newHighData.stocks}
            rowKey="symbol"
            size="small"
            pagination={false}
            columns={[
              { title: '股票', dataIndex: 'stock_name', key: 'stock_name', width: 100 },
              { title: '代码', dataIndex: 'symbol', key: 'symbol', width: 90, render: (s) => <span style={{ color: '#58a6ff' }}>{s}</span> },
              { title: '收盘', dataIndex: 'close', key: 'close', width: 70, align: 'right', render: (v) => v?.toFixed(2) },
              { title: '20日', dataIndex: 'high_20d', key: 'high_20d', width: 50, align: 'center', render: (v) => v ? <Tag color="orange" style={{ margin: 0 }}>20</Tag> : '-' },
              { title: '60日', dataIndex: 'high_60d', key: 'high_60d', width: 50, align: 'center', render: (v) => v ? <Tag color="purple" style={{ margin: 0 }}>60</Tag> : '-' },
              { title: '250日', dataIndex: 'high_250d', key: 'high_250d', width: 50, align: 'center', render: (v) => v ? <Tag color="red" style={{ margin: 0 }}>250</Tag> : '-' },
            ]}
          />
        )}
        {newHighData?.stocks && newHighData.stocks.length === 0 && !newHighLoading && (
          <Empty description="该板块暂无新高股票数据" />
        )}
      </Modal>
    </>
  )
}

// ------ 新面孔信号 (Right) ------

function NewFacesPanel({ data, tradeDate }) {
  const [driftTarget, setDriftTarget] = useState(null)

  if (!data || data.length === 0) {
    return <Empty description="暂无新面孔异动" />
  }

  const columns = [
    {
      title: '板块',
      dataIndex: 'sector_name',
      key: 'sector_name',
      sorter: (a, b) => a.sector_name.localeCompare(b.sector_name, 'zh'),
      render: (name, record) => {
        const isFirstTimer = record.yesterday_rank > 30
        return (
          <span style={{
            color: isFirstTimer ? '#b37feb' : undefined,
            fontWeight: isFirstTimer ? 600 : undefined,
          }}>
            {isFirstTimer && '🆕 '}
            <DriftLink onClick={() => setDriftTarget({ sector_name: record.sector_name, source: record.source })}>{name}</DriftLink>
          </span>
        )
      },
    },
    {
      title: '今日排名',
      dataIndex: 'today_rank',
      key: 'today_rank',
      width: 80,
      align: 'center',
      sorter: (a, b) => a.today_rank - b.today_rank,
      render: (r) => <Tag color="gold">🏆 {r}</Tag>,
    },
    {
      title: '昨日排名',
      dataIndex: 'yesterday_rank',
      key: 'yesterday_rank',
      width: 80,
      align: 'center',
      sorter: (a, b) => a.yesterday_rank - b.yesterday_rank,
      render: (r) => <span style={{ color: '#8c8c8c' }}>{r > 30 ? `${r}名外` : r}</span>,
    },
    {
      title: '数据源',
      dataIndex: 'source',
      key: 'source',
      width: 80,
      align: 'center',
      sorter: (a, b) => a.source.localeCompare(b.source),
      render: (s) => <Tag color={s === 'sector_score' ? 'purple' : 'blue'}>{s === 'sector_score' ? '评分' : '宽度'}</Tag>,
    },
    {
      title: '位次跃升',
      dataIndex: 'rank_jump',
      key: 'rank_jump',
      width: 120,
      align: 'center',
      sorter: (a, b) => a.rank_jump - b.rank_jump,
      render: (jump, record) => {
        const isBigJump = jump >= 30
        return (
          <span style={{
            color: isBigJump ? '#b37feb' : '#52c41a',
            fontWeight: 600,
            fontSize: isBigJump ? 15 : 13,
            animation: isBigJump ? 'pulse 1.5s infinite' : undefined,
          }}>
            <RocketOutlined style={{ marginRight: 4 }} />
            +{jump}位
          </span>
        )
      },
    },
  ]

  return (
    <div>
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.6; }
        }
      `}</style>
      <Table
        dataSource={data}
        columns={columns}
        rowKey="sector_name"
        size="small"
        pagination={false}
        locale={{ emptyText: '暂无新面孔异动' }}
      />
      <IntradayDriftModal
        sectorName={driftTarget?.sector_name}
        source={driftTarget?.source}
        tradeDate={tradeDate}
        onClose={() => setDriftTarget(null)}
      />
    </div>
  )
}

// ------ 暗线挖掘 (Climbing Sectors) ------

function ClimbingSectorsPanel({ data, tradeDate }) {
  const [triggerNewHigh, { data: newHighData, isFetching: newHighLoading }] = useLazyGetNewHighStocksQuery()
  const [newHighModal, setNewHighModal] = useState(null)
  const [driftTarget, setDriftTarget] = useState(null)

  if (!data || data.length === 0) {
    return <Empty description="暂无爬坡板块" />
  }

  const handleHighClick = (sectorName, title) => {
    setNewHighModal({ sector_name: sectorName, title })
    triggerNewHigh({ sector_name: sectorName, trade_date: tradeDate })
  }

  const columns = [
    {
      title: '板块',
      dataIndex: 'sector_name',
      key: 'sector_name',
      sorter: (a, b) => a.sector_name.localeCompare(b.sector_name, 'zh'),
      render: (name, record) => (
        <DriftLink onClick={() => setDriftTarget({ sector_name: record.sector_name, source: record.source })}>{name}</DriftLink>
      ),
    },
    {
      title: '数据源',
      dataIndex: 'source',
      key: 'source',
      width: 70,
      align: 'center',
      sorter: (a, b) => a.source.localeCompare(b.source),
      render: (s) => <Tag color={s === 'sector_score' ? 'purple' : 'blue'}>{s === 'sector_score' ? '评分' : '宽度'}</Tag>,
    },
    {
      title: '前天',
      dataIndex: 'rank_t2',
      key: 'rank_t2',
      width: 60,
      align: 'center',
      sorter: (a, b) => a.rank_t2 - b.rank_t2,
      render: (r) => <span style={{ color: '#8c8c8c' }}>{r}</span>,
    },
    {
      title: '昨天',
      dataIndex: 'rank_t1',
      key: 'rank_t1',
      width: 60,
      align: 'center',
      sorter: (a, b) => a.rank_t1 - b.rank_t1,
      render: (r) => <span style={{ color: '#faad14' }}>{r}</span>,
    },
    {
      title: '今天',
      dataIndex: 'rank_t0',
      key: 'rank_t0',
      width: 60,
      align: 'center',
      sorter: (a, b) => a.rank_t0 - b.rank_t0,
      render: (r) => <Tag color="cyan">{r}</Tag>,
    },
    {
      title: '位次跃升',
      dataIndex: 'rank_jump',
      key: 'rank_jump',
      width: 90,
      align: 'center',
      sorter: (a, b) => a.rank_jump - b.rank_jump,
      render: (jump) => (
        <span style={{ color: '#13c2c2', fontWeight: 600 }}>
          <RiseOutlined style={{ marginRight: 4 }} />+{jump}
        </span>
      ),
    },
    {
      title: '资金分',
      dataIndex: 'money_t0',
      key: 'money_t0',
      width: 70,
      align: 'right',
      sorter: (a, b) => a.money_t0 - b.money_t0,
      render: (v) => <span style={{ color: '#c9d1d9' }}>{v?.toFixed(1)}</span>,
    },
    {
      title: '20日新高',
      dataIndex: 'high_20d_count',
      key: 'high_20d_count',
      width: 72,
      align: 'center',
      sorter: (a, b) => a.high_20d_count - b.high_20d_count,
      render: (v, record) => {
        const canClick = v > 0
        const prev = record.high_20d_prev ?? 0
        const arrow = v > prev ? ' ↑' : v < prev ? ' ↓' : ''
        const arrowColor = v > prev ? '#e84749' : v < prev ? '#3f8600' : '#8c8c8c'
        return (
          <span
            onClick={canClick ? () => handleHighClick(record.sector_name, `${record.sector_name} · 20日新高`) : undefined}
            style={{ color: '#c9d1d9', fontWeight: canClick ? 600 : 400, cursor: canClick ? 'pointer' : 'default', textDecoration: canClick ? 'underline' : 'none' }}>
            {v || 0}
            <Tooltip title={arrow ? `上一交易日: ${prev}` : null}><span style={{ color: arrowColor, fontSize: 10 }}>{arrow}</span></Tooltip>
          </span>
        )
      },
    },
    {
      title: '60日新高',
      dataIndex: 'high_60d_count',
      key: 'high_60d_count',
      width: 72,
      align: 'center',
      sorter: (a, b) => a.high_60d_count - b.high_60d_count,
      render: (v, record) => {
        const canClick = v > 0
        const prev = record.high_60d_prev ?? 0
        const arrow = v > prev ? ' ↑' : v < prev ? ' ↓' : ''
        const arrowColor = v > prev ? '#e84749' : v < prev ? '#3f8600' : '#8c8c8c'
        return (
          <span
            onClick={canClick ? () => handleHighClick(record.sector_name, `${record.sector_name} · 60日新高`) : undefined}
            style={{ color: '#c9d1d9', fontWeight: canClick ? 600 : 400, cursor: canClick ? 'pointer' : 'default', textDecoration: canClick ? 'underline' : 'none' }}>
            {v || 0}
            <Tooltip title={arrow ? `上一交易日: ${prev}` : null}><span style={{ color: arrowColor, fontSize: 10 }}>{arrow}</span></Tooltip>
          </span>
        )
      },
    },
    {
      title: '250日新高',
      dataIndex: 'high_250d_count',
      key: 'high_250d_count',
      width: 78,
      align: 'center',
      sorter: (a, b) => a.high_250d_count - b.high_250d_count,
      render: (v, record) => {
        const canClick = v > 0
        const prev = record.high_250d_prev ?? 0
        const arrow = v > prev ? ' ↑' : v < prev ? ' ↓' : ''
        const arrowColor = v > prev ? '#e84749' : v < prev ? '#3f8600' : '#8c8c8c'
        return (
          <span
            onClick={canClick ? () => handleHighClick(record.sector_name, `${record.sector_name} · 250日新高`) : undefined}
            style={{ color: '#c9d1d9', fontWeight: canClick ? 600 : 400, cursor: canClick ? 'pointer' : 'default', textDecoration: canClick ? 'underline' : 'none' }}>
            {v || 0}
            <Tooltip title={arrow ? `上一交易日: ${prev}` : null}><span style={{ color: arrowColor, fontSize: 10 }}>{arrow}</span></Tooltip>
          </span>
        )
      },
    },
  ]

  // Top-3 20日新高 highlighting
  const top3Vals20d = useMemo(() => {
    return [...new Set(data.map((d) => d.high_20d_count || 0))].sort((a, b) => b - a).slice(0, 3)
  }, [data])
  const top3Colors = ['#5c3d00', '#1a3a5c', '#4a1a2e']

  return (
    <>
      <Table
        dataSource={data}
        columns={columns}
        rowKey={(record) => `${record.sector_name}-${record.source}`}
        size="small"
        pagination={false}
        onRow={(record) => {
          const v = record.high_20d_count || 0
          const rank = top3Vals20d.indexOf(v)
          if (v > 0 && rank >= 0) {
            return { style: { backgroundColor: top3Colors[rank] } }
          }
          return {}
        }}
      />
      <IntradayDriftModal
        sectorName={driftTarget?.sector_name}
        source={driftTarget?.source}
        tradeDate={tradeDate}
        onClose={() => setDriftTarget(null)}
      />
      <Modal
        title={newHighModal?.title || '新高股票'}
        open={!!newHighModal}
        onCancel={() => setNewHighModal(null)}
        footer={null}
        width={560}
      >
        {newHighLoading && <Spin style={{ display: 'block', margin: '20px auto' }} />}
        {newHighData?.stocks && newHighData.stocks.length > 0 && (
          <Table
            dataSource={newHighData.stocks}
            rowKey="symbol"
            size="small"
            pagination={false}
            columns={[
              { title: '股票', dataIndex: 'stock_name', key: 'stock_name', width: 100 },
              { title: '代码', dataIndex: 'symbol', key: 'symbol', width: 90, render: (s) => <span style={{ color: '#58a6ff' }}>{s}</span> },
              { title: '收盘', dataIndex: 'close', key: 'close', width: 70, align: 'right', render: (v) => v?.toFixed(2) },
              { title: '20日', dataIndex: 'high_20d', key: 'high_20d', width: 50, align: 'center', render: (v) => v ? <Tag color="orange" style={{ margin: 0 }}>20</Tag> : '-' },
              { title: '60日', dataIndex: 'high_60d', key: 'high_60d', width: 50, align: 'center', render: (v) => v ? <Tag color="purple" style={{ margin: 0 }}>60</Tag> : '-' },
              { title: '250日', dataIndex: 'high_250d', key: 'high_250d', width: 50, align: 'center', render: (v) => v ? <Tag color="red" style={{ margin: 0 }}>250</Tag> : '-' },
            ]}
          />
        )}
        {newHighData?.stocks && newHighData.stocks.length === 0 && !newHighLoading && (
          <Empty description="该板块暂无新高股票数据" />
        )}
      </Modal>
    </>
  )
}

// ------ 冰点回升信号 (Bottom) ------

function IceRecoveryPanel({ data, tradeDate }) {
  const [driftTarget, setDriftTarget] = useState(null)

  // Build data for bar chart: each sector shows prev 5d avg vs today
  const chartData = useMemo(() => {
    return (data || []).map(item => {
      const prevAvg = item.prev_5d_rates && item.prev_5d_rates.length > 0
        ? item.prev_5d_rates.reduce((a, b) => a + b, 0) / item.prev_5d_rates.length
        : 0
      return {
        sector_name: item.sector_name,
        prev_5d_avg: Math.round(prevAvg),
        today_rate: Math.round(item.red_rate),
      }
    })
  }, [data])

  if (!data || data.length === 0) {
    return <Empty description="暂无冰点回升信号（好事，说明市场没有极度压抑后反弹的情况）" />
  }

  const columns = [
    {
      title: '板块',
      dataIndex: 'sector_name',
      key: 'sector_name',
      render: (name) => (
        <span>
          <ThunderboltOutlined style={{ color: '#1677ff', marginRight: 6 }} />
          <DriftLink onClick={() => setDriftTarget({ sector_name: name, source: 'sector_breadth' })}>{name}</DriftLink>
          <Tag color="blue" style={{ marginLeft: 8, fontSize: 10 }}>破冰反转</Tag>
        </span>
      ),
    },
    {
      title: '今日红盘率',
      dataIndex: 'red_rate',
      key: 'red_rate',
      width: 100,
      align: 'center',
      render: (r) => <b style={{ color: '#52c41a', fontSize: 16 }}>{r}%</b>,
    },
    {
      title: '前5日最高',
      dataIndex: 'prev_5d_max',
      key: 'prev_5d_max',
      width: 100,
      align: 'center',
      render: (r) => <span style={{ color: '#8c8c8c' }}>{r ? `${r}%` : 'N/A'}</span>,
    },
    {
      title: '弹簧效应',
      dataIndex: 'red_rate',
      key: 'spring',
      width: 200,
      render: (today, record) => {
        const prevAvg = record.prev_5d_rates && record.prev_5d_rates.length > 0
          ? record.prev_5d_rates.reduce((a, b) => a + b, 0) / record.prev_5d_rates.length
          : 0
        const maxBar = Math.max(today, prevAvg, 1)
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {/* Grey bar: prev 5d avg */}
            <Tooltip title={`前5日均值: ${Math.round(prevAvg)}%`}>
              <div style={{
                width: Math.max((prevAvg / maxBar) * 60, 2),
                height: 8, borderRadius: 4,
                background: '#434343',
              }} />
            </Tooltip>
            <span style={{ color: '#8c8c8c', fontSize: 11 }}>→</span>
            {/* Colored bar: today */}
            <Tooltip title={`今日爆发: ${Math.round(today)}%`}>
              <div style={{
                width: Math.max((today / maxBar) * 60, 2),
                height: 16, borderRadius: 4,
                background: 'linear-gradient(90deg, #1677ff, #52c41a)',
              }} />
            </Tooltip>
          </div>
        )
      },
    },
  ]

  return (
    <div>
      {/* Spring chart */}
      {chartData.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ color: '#8c8c8c', fontSize: 12, marginBottom: 8 }}>
            🧊→🔥 弹簧效应对比（灰=前5日平均 · 彩=今日爆发）
          </div>
          <ResponsiveContainer width="100%" height={Math.max(chartData.length * 36, 80)}>
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ left: 60, right: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" />
              <XAxis type="number" domain={[0, 100]} tick={{ fill: '#8c8c8c', fontSize: 11 }} />
              <YAxis dataKey="sector_name" type="category" tick={{ fill: '#ccc', fontSize: 12 }} width={80} />
              <ReTooltip
                contentStyle={{ background: '#141414', border: '1px solid #333', borderRadius: 8 }}
              />
              <Bar dataKey="prev_5d_avg" fill="#434343" name="前5日均值" barSize={12} />
              <Bar dataKey="today_rate" fill="#1677ff" name="今日" barSize={12}>
                {chartData.map((_, idx) => (
                  <Cell key={idx} fill="url(#springGradient)" />
                ))}
              </Bar>
              <defs>
                <linearGradient id="springGradient" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#1677ff" />
                  <stop offset="100%" stopColor="#52c41a" />
                </linearGradient>
              </defs>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <Table
        dataSource={data}
        columns={columns}
        rowKey="sector_name"
        size="small"
        pagination={false}
        locale={{ emptyText: '暂无' }}
      />
      <IntradayDriftModal
        sectorName={driftTarget?.sector_name}
        source={driftTarget?.source}
        tradeDate={tradeDate}
        onClose={() => setDriftTarget(null)}
      />
    </div>
  )
}

// ------ 资金抱团度 ------

function ConcentrationPanel({ data, tradeDate }) {
  const [triggerNewHigh, { data: newHighData, isFetching: newHighLoading }] = useLazyGetNewHighStocksQuery()
  const [newHighModal, setNewHighModal] = useState(null)
  const [driftTarget, setDriftTarget] = useState(null)

  if (!data || data.length === 0) {
    return <Empty description="暂无大兵团共振板块" />
  }

  const handleHighClick = (sectorName, title) => {
    setNewHighModal({ sector_name: sectorName, title })
    triggerNewHigh({ sector_name: sectorName, trade_date: tradeDate })
  }

  const highCol = (title, field, prevField) => ({
    title,
    dataIndex: field,
    key: field,
    width: 80,
    align: 'center',
    sorter: (a, b) => (a[field] || 0) - (b[field] || 0),
    render: (v, record) => {
      const canClick = v > 0
      const prev = record[prevField] ?? 0
      const arrow = v > prev ? ' ↑' : v < prev ? ' ↓' : ''
      const arrowColor = v > prev ? '#e84749' : v < prev ? '#3f8600' : '#8c8c8c'
      return (
        <span
          onClick={canClick ? () => handleHighClick(record.sector_name, `${record.sector_name} · ${title}`) : undefined}
          style={{ color: '#c9d1d9', fontWeight: canClick ? 600 : 400, cursor: canClick ? 'pointer' : 'default', textDecoration: canClick ? 'underline' : 'none' }}>
          {v || 0}
          <Tooltip title={arrow ? `上一交易日: ${prev}` : null}><span style={{ color: arrowColor, fontSize: 10 }}>{arrow}</span></Tooltip>
        </span>
      )
    },
  })

  const columns = [
    {
      title: '板块',
      dataIndex: 'sector_name',
      key: 'sector_name',
      render: (name) => (
        <span>
          <TrophyOutlined style={{ color: '#faad14', marginRight: 6 }} />
          <DriftLink onClick={() => setDriftTarget({ sector_name: name, source: 'sector_breadth' })}>{name}</DriftLink>
        </span>
      ),
    },
    {
      title: '成分股数',
      dataIndex: 'total_stocks',
      key: 'total_stocks',
      width: 100,
      align: 'center',
      sorter: (a, b) => a.total_stocks - b.total_stocks,
    },
    {
      title: '红盘率',
      dataIndex: 'red_rate',
      key: 'red_rate',
      width: 100,
      align: 'center',
      render: (r) => <b style={{ color: r >= 95 ? '#faad14' : '#52c41a' }}>{r}%</b>,
      sorter: (a, b) => a.red_rate - b.red_rate,
    },
    {
      title: '共振强度',
      dataIndex: 'red_rate',
      key: 'resonance',
      width: 160,
      render: (r, record) => {
        const power = r >= 95 ? '🔥🔥🔥 超强共振'
          : r >= 90 ? '🔥🔥 强共振'
            : '🔥 共振'
        const desc = record.total_stocks >= 50 ? '大兵团' : '中等集群'
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Progress
              percent={Math.round(r)}
              size="small"
              strokeColor={r >= 95 ? '#faad14' : '#52c41a'}
              style={{ width: 80, margin: 0 }}
              showInfo={false}
            />
            <span style={{ fontSize: 11, color: '#8c8c8c' }}>
              {power} · {desc}
            </span>
          </div>
        )
      },
    },
    highCol('20日新高', 'high_20d_count', 'high_20d_prev'),
    highCol('60日新高', 'high_60d_count', 'high_60d_prev'),
    highCol('250日新高', 'high_250d_count', 'high_250d_prev'),
  ]

  return (
    <>
      <Table
        dataSource={data}
        columns={columns}
        rowKey="sector_name"
        size="small"
        pagination={false}
        locale={{ emptyText: '暂无' }}
      />
      <IntradayDriftModal
        sectorName={driftTarget?.sector_name}
        source={driftTarget?.source}
        tradeDate={tradeDate}
        onClose={() => setDriftTarget(null)}
      />
      <Modal
        title={newHighModal?.title || '新高股票'}
        open={!!newHighModal}
        onCancel={() => setNewHighModal(null)}
        footer={null}
        width={560}
      >
        {newHighLoading && <Spin style={{ display: 'block', margin: '20px auto' }} />}
        {newHighData?.stocks && newHighData.stocks.length > 0 && (
          <Table
            dataSource={newHighData.stocks}
            rowKey="symbol"
            size="small"
            pagination={false}
            columns={[
              { title: '股票', dataIndex: 'stock_name', key: 'stock_name', width: 100 },
              { title: '代码', dataIndex: 'symbol', key: 'symbol', width: 90, render: (s) => <span style={{ color: '#58a6ff' }}>{s}</span> },
              { title: '收盘', dataIndex: 'close', key: 'close', width: 70, align: 'right', render: (v) => v?.toFixed(2) },
              { title: '20日', dataIndex: 'high_20d', key: 'high_20d', width: 50, align: 'center', render: (v) => v ? <Tag color="orange" style={{ margin: 0 }}>20</Tag> : '-' },
              { title: '60日', dataIndex: 'high_60d', key: 'high_60d', width: 50, align: 'center', render: (v) => v ? <Tag color="purple" style={{ margin: 0 }}>60</Tag> : '-' },
              { title: '250日', dataIndex: 'high_250d', key: 'high_250d', width: 50, align: 'center', render: (v) => v ? <Tag color="red" style={{ margin: 0 }}>250</Tag> : '-' },
            ]}
          />
        )}
        {newHighData?.stocks && newHighData.stocks.length === 0 && !newHighLoading && (
          <Empty description="该板块暂无新高股票数据" />
        )}
      </Modal>
    </>
  )
}

// ------ 成交额占比分位数漂移 (amount_ratio quantile drift) ------

const AR_DRIFT_PALETTE = ['#1677ff', '#faad14', '#b37feb', '#13c2c2', '#ff4d4f', '#52c41a', '#fa541c', '#2f54eb']

const fmtYuan = (v) => {
  if (v == null || !isFinite(v)) return '--'
  const abs = Math.abs(v)
  if (abs >= 1e12) return `${(v / 1e12).toFixed(2)}万亿`
  if (abs >= 1e8) return `${(v / 1e8).toFixed(2)}亿`
  if (abs >= 1e4) return `${(v / 1e4).toFixed(1)}万`
  return v.toFixed(0)
}

function AmountRatioDriftPanel({ queryDate, selectedSectors, onAdd, onRemove }) {
  const { data: sectorList } = useGetSectorNamesQuery()
  const sectors = sectorList?.sectors || []
  const [window, setWindow] = useState(60)

  const { data: driftData, isFetching } = useGetAmountRatioDriftQuery(
    { sectors: selectedSectors, trade_date: queryDate },
    { skip: !queryDate || selectedSectors.length === 0 },
  )

  // Merge every sector's series into a date-keyed table for the chart.
  const { chartData, series, divDots } = useMemo(() => {
    const map = new Map()
    const names = []
    for (const sec of driftData?.sectors || []) {
      names.push(sec.sector_name)
      for (const p of sec.points || []) {
        if (!map.has(p.trade_date)) map.set(p.trade_date, { trade_date: p.trade_date })
        const row = map.get(p.trade_date)
        row[sec.sector_name] = p[`pct${window}`] ?? null
        row[`${sec.sector_name}__sector_amount`] = p.sector_amount
        row[`${sec.sector_name}__pct_change`] = p.pct_change
        row[`${sec.sector_name}__price_trend_10d`] = p.price_trend_10d
        row[`${sec.sector_name}__ar_delta_10d`] = p.ar_delta_10d
        row[`${sec.sector_name}__amount_ratio`] = p.amount_ratio
        row[`${sec.sector_name}__div`] = p.divergence
        row.__market_amount = p.market_amount
      }
    }
    let data = [...map.values()].sort((a, b) => (a.trade_date < b.trade_date ? -1 : 1))
    // Drop the leading warm-up days (where the trailing window has no value yet)
    // so the line always starts at the left edge instead of mid-chart.
    let firstValid = data.findIndex((row) => names.some((n) => row[n] != null))
    if (firstValid < 0) firstValid = 0
    data = data.slice(firstValid)
    // Collect divergence markers (量价背离) on the trimmed date range.
    const dots = []
    for (const row of data) {
      for (const n of names) {
        const d = row[`${n}__div`]
        if (d && row[n] != null) dots.push({ x: row.trade_date, y: row[n], type: d, sector: n })
      }
    }
    return { chartData: data, series: names, divDots: dots }
  }, [driftData, window])

  const renderTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null
    const row = payload[0].payload || {}
    return (
      <div style={{ background: '#131a26', border: '1px solid #1e293b', borderRadius: 8, padding: '8px 12px', fontSize: 12 }}>
        <div style={{ color: '#c9d1d9', marginBottom: 2 }}>{label}</div>
        <div style={{ color: '#8c8c8c', marginBottom: 6 }}>大盘成交额：{fmtYuan(row.__market_amount)}</div>
        {payload.map((entry) => {
          const chg = row[`${entry.name}__pct_change`]
          const pt10 = row[`${entry.name}__price_trend_10d`]
          const ar10 = row[`${entry.name}__ar_delta_10d`]
          const arPct = row[`${entry.name}__amount_ratio`]
          const div = row[`${entry.name}__div`]
          return (
            <div key={entry.dataKey} style={{ marginBottom: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#c9d1d9' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: entry.color, display: 'inline-block' }} />
                <span>{entry.name}</span>
                <span style={{ marginLeft: 6, color: entry.color, fontWeight: 500 }}>
                  分位 {entry.value == null ? '--' : `${Number(entry.value).toFixed(1)}%`}
                </span>
                <span style={{ color: '#c9d1d9' }}>占比 {arPct == null ? '--' : `${Number(arPct).toFixed(2)}%`}</span>
                <span style={{ marginLeft: 'auto', color: '#8c8c8c' }}>{fmtYuan(row[`${entry.name}__sector_amount`])}</span>
              </div>
              <div style={{ fontSize: 11, color: '#8c8c8c', marginLeft: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>当日 <span style={{ color: chg >= 0 ? '#ff4d4f' : '#52c41a' }}>{chg == null ? '--' : `${chg > 0 ? '+' : ''}${chg.toFixed(2)}%`}</span></span>
                <span>10日 <span style={{ color: pt10 >= 0 ? '#ff4d4f' : '#52c41a' }}>{pt10 == null ? '--' : `${pt10 > 0 ? '+' : ''}${pt10.toFixed(2)}%`}</span></span>
                <span>占比Δ <span style={{ color: ar10 >= 0 ? '#ff4d4f' : '#52c41a' }}>{ar10 == null ? '--' : `${ar10 > 0 ? '+' : ''}${ar10.toFixed(2)}pp`}</span></span>
                {div === 'top' && <span style={{ color: '#ff4d4f', fontWeight: 600 }}>▲ 顶背离</span>}
                {div === 'bottom' && <span style={{ color: '#52c41a', fontWeight: 600 }}>▼ 底背离</span>}
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <Card
      size="small"
      style={{ marginBottom: 16 }}
      title={
        <span>
          <ThunderboltOutlined style={{ marginRight: 8, color: '#13c2c2' }} />
          成交额占比分位数漂移
          <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
            板块成交额占全市场比例的 30/60/180 日分位数 — 数值越高代表吸金强度越极端,这个指标用来预测见顶，天量见天价，天量滞涨
          </span>
        </span>
      }
      styles={{ header: { borderBottom: '1px solid #21262d', background: 'rgba(19,194,194,0.05)' } }}
    >
      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ color: '#c9d1d9', fontWeight: 500, whiteSpace: 'nowrap' }}>添加板块：</span>
        <Select
          showSearch
          value={null}
          placeholder="搜索板块名称..."
          style={{ width: 220 }}
          onChange={onAdd}
          filterOption={(input, option) => (option?.label ?? '').includes(input)}
          options={sectors.map((s) => ({ value: s, label: s }))}
        />
        <Radio.Group value={window} onChange={(e) => setWindow(e.target.value)} size="small" optionType="button" buttonStyle="solid">
          <Radio.Button value={30}>30日</Radio.Button>
          <Radio.Button value={60}>60日</Radio.Button>
          <Radio.Button value={180}>180日</Radio.Button>
        </Radio.Group>
        {isFetching && <Spin size="small" />}
      </div>

      <div style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {series.map((name, i) => (
          <Tag
            key={name}
            closable
            onClose={() => onRemove(name)}
            color={AR_DRIFT_PALETTE[i % AR_DRIFT_PALETTE.length]}
            style={{ marginRight: 0 }}
          >
            {name}
          </Tag>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, color: '#8c8c8c', marginBottom: 8 }}>
        <span><span style={{ color: '#ff4d4f', fontWeight: 600 }}>●</span> 顶背离(10日)：占比升、价跌</span>
        <span><span style={{ color: '#52c41a', fontWeight: 600 }}>●</span> 底背离(10日)：占比降、价涨</span>
      </div>

      {!isFetching && chartData.length === 0 ? (
        <Empty description="请添加板块查看成交额占比分位数漂移" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="trade_date" stroke="#8c8c8c" tick={{ fill: '#8c8c8c', fontSize: 11 }} minTickGap={40} />
            <YAxis domain={[0, 100]} stroke="#8c8c8c" tick={{ fill: '#8c8c8c', fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
            <ReTooltip content={renderTooltip} />
            <ReferenceLine y={50} stroke="#8c8c8c" strokeDasharray="4 4" label={{ value: '中位 50%', fill: '#8c8c8c', fontSize: 10, position: 'insideTopLeft' }} />
            <ReferenceLine y={90} stroke="#ff4d4f" strokeDasharray="4 4" label={{ value: '过热 90%', fill: '#ff4d4f', fontSize: 10, position: 'insideTopRight' }} />
            <ReferenceLine y={10} stroke="#52c41a" strokeDasharray="4 4" label={{ value: '冷清 10%', fill: '#52c41a', fontSize: 10, position: 'insideBottomRight' }} />
            {series.map((name, i) => (
              <Line
                key={name}
                type="monotone"
                dataKey={name}
                name={name}
                stroke={AR_DRIFT_PALETTE[i % AR_DRIFT_PALETTE.length]}
                strokeWidth={2}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
            ))}
            {divDots.map((d, i) => (
              <ReferenceDot
                key={`${d.sector}-${d.x}-${i}`}
                x={d.x}
                y={d.y}
                r={4}
                fill={d.type === 'top' ? '#ff4d4f' : '#52c41a'}
                stroke="#0b0f17"
                strokeWidth={1}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </Card>
  )
}

// ------ 板块排名漂移 ------

function SectorDriftPanel() {
  const { data: sectorList } = useGetSectorNamesQuery()
  const [triggerDrift, { data: driftData, isFetching: driftLoading }] = useLazyGetSectorDriftQuery()
  const [selectedSector, setSelectedSector] = useState(null)
  const [options, setOptions] = useState([])
  const [useMA, setUseMA] = useState(false)
  const [driftDays, setDriftDays] = useState(30)

  const sectors = sectorList?.sectors || []

  const onSearch = (text) => {
    if (!text) { setOptions([]); return }
    setOptions(
      sectors
        .filter((s) => s.includes(text))
        .slice(0, 15)
        .map((s) => ({ value: s }))
    )
  }

  const fetchDrift = (sector, days) => {
    setSelectedSector(sector)
    triggerDrift({ sector_name: sector, days })
  }

  const onSelect = (value) => {
    fetchDrift(value, driftDays)
  }

  const onDaysChange = (e) => {
    const days = e.target.value
    setDriftDays(days)
    if (selectedSector) {
      triggerDrift({ sector_name: selectedSector, days })
    }
  }

  // Compute 5-day moving average for a nullable value array
  const ma5 = (arr) => {
    const result = []
    for (let i = 0; i < arr.length; i++) {
      let sum = 0, count = 0
      for (let j = Math.max(0, i - 4); j <= i; j++) {
        if (arr[j] != null) { sum += arr[j]; count++ }
      }
      result.push(count > 0 ? Math.round(sum / count) : null)
    }
    return result
  }

  // Prepare chart data
  const { chartData, rankTicks } = useMemo(() => {
    if (!driftData?.points) return { chartData: [], rankTicks: [] }
    const pts = driftData.points
    const raw = pts.map((p) => ({
      trade_date: p.trade_date,
      rank: p.rank_pos,
      red_rate: p.red_rate,
      score_rank: p.score_rank_pos,
    }))
    if (!useMA) {
      const allRanks = pts.flatMap((p) => [p.rank_pos, p.score_rank_pos].filter(Boolean))
      const maxRank = Math.max(...allRanks, 50)
      const ticks = []
      for (let t = 0; t <= maxRank + 49; t += 50) ticks.push(t)
      return { chartData: raw, rankTicks: ticks }
    }
    // 5-day MA
    const rankMA = ma5(raw.map((d) => d.rank))
    const scoreMA = ma5(raw.map((d) => d.score_rank))
    const rateMA = ma5(raw.map((d) => d.red_rate))
    const maData = raw.map((d, i) => ({
      trade_date: d.trade_date,
      rank: rankMA[i],
      red_rate: rateMA[i],
      score_rank: scoreMA[i],
    }))
    const allRanks = maData.flatMap((p) => [p.rank, p.score_rank].filter(Boolean))
    const maxRank = Math.max(...allRanks, 50)
    const ticks = []
    for (let t = 0; t <= maxRank + 49; t += 50) ticks.push(t)
    return { chartData: maData, rankTicks: ticks }
  }, [driftData, useMA])

  return (
    <div>
      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ color: '#c9d1d9', fontWeight: 500, whiteSpace: 'nowrap' }}>板块名称：</span>
        <AutoComplete
          value={selectedSector}
          options={options}
          onSearch={onSearch}
          onSelect={onSelect}
          onChange={(v) => { if (!v) { setSelectedSector(null); setOptions([]) } }}
          style={{ width: 240 }}
          placeholder="输入板块名称搜索..."
        >
          <Input allowClear />
        </AutoComplete>
        {driftData && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#8c8c8c' }}>
            <Switch size="small" checked={useMA} onChange={setUseMA} />
            5日均线
          </span>
        )}
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <Radio.Group value={driftDays} onChange={onDaysChange} size="small" optionType="button" buttonStyle="solid">
            <Radio.Button value={30}>30日</Radio.Button>
            <Radio.Button value={60}>60日</Radio.Button>
            <Radio.Button value={365}>全部</Radio.Button>
          </Radio.Group>
        </span>
      </div>

      {driftLoading && <Spin style={{ display: 'block', margin: '20px auto' }} />}

      {driftData && chartData.length > 0 && (
        <div>
          <div style={{ color: '#8c8c8c', fontSize: 12, marginBottom: 8 }}>
            📉 排名漂移图（蓝=宽度排名 · 绿=评分排名 · 橙=红盘率%）{useMA ? ' · 5日均线' : ''}
          </div>
          <ResponsiveContainer width="100%" height={440}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" />
              <XAxis
                dataKey="trade_date"
                tick={{ fill: '#8c8c8c', fontSize: 11 }}
                tickFormatter={(v) => dayjs(v).format('MM/DD')}
              />
              {/* Inverted rank Y axis: top = rank 1 (best) */}
              <YAxis
                yAxisId="rank"
                orientation="left"
                tick={{ fill: '#1677ff', fontSize: 11 }}
                reversed
                domain={[1, 'auto']}
                ticks={rankTicks}
                label={{ value: '排名 (↓越小越强)', angle: -90, position: 'insideLeft', style: { fill: '#1677ff', fontSize: 10 } }}
              />
              <YAxis
                yAxisId="rate"
                orientation="right"
                tick={{ fill: '#fa8c16', fontSize: 11 }}
                domain={[0, 100]}
                label={{ value: '红盘率%', angle: 90, position: 'insideRight', style: { fill: '#fa8c16', fontSize: 10 } }}
              />
              <ReTooltip
                contentStyle={{ background: '#141414', border: '1px solid #333', borderRadius: 8 }}
                labelFormatter={(v) => dayjs(v).format('YYYY-MM-DD')}
                formatter={(value, name) => {
                  const maSuffix = useMA ? '(5日均)' : ''
                  if (name === 'rank') return [`第 ${value} 名`, `宽度排名${maSuffix}`]
                  if (name === 'score_rank') return [`第 ${value} 名`, `评分排名${maSuffix}`]
                  if (name === 'red_rate') return [`${value}%`, `红盘率${maSuffix}`]
                  return [value, name]
                }}
              />
              <ReferenceLine y={5} yAxisId="rank" stroke="#52c41a" strokeDasharray="4 4" />
              <ReferenceLine y={10} yAxisId="rank" stroke="#faad14" strokeDasharray="4 4" />
              <Line
                type="monotone"
                dataKey="rank"
                yAxisId="rank"
                stroke="#1677ff"
                strokeWidth={2}
                dot={{ r: useMA ? 0 : 3, fill: '#1677ff' }}
                name="宽度排名"
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="score_rank"
                yAxisId="rank"
                stroke="#52c41a"
                strokeWidth={2}
                dot={{ r: useMA ? 0 : 3, fill: '#52c41a' }}
                name="评分排名"
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="red_rate"
                yAxisId="rate"
                stroke="#fa8c16"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                dot={false}
                name="红盘率"
              />
            </LineChart>
          </ResponsiveContainer>
          {/* Summary stats */}
          <Row gutter={12} style={{ marginTop: 12 }}>
            <Col span={6}>
              <Statistic
                title="宽度排名"
                value={chartData[chartData.length - 1]?.rank ?? '--'}
                suffix="名"
                valueStyle={{ fontSize: 16, color: '#1677ff' }}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title="评分排名"
                value={chartData[chartData.length - 1]?.score_rank ?? '--'}
                suffix="名"
                valueStyle={{ fontSize: 16, color: '#52c41a' }}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title="30日最佳(评分)"
                value={chartData.filter(d => d.score_rank).length > 0 ? Math.min(...chartData.filter(d => d.score_rank).map(d => d.score_rank)) : '--'}
                suffix="名"
                valueStyle={{ fontSize: 16, color: '#52c41a' }}
              />
            </Col>
            <Col span={6}>
              <Statistic
                title="当前红盘率"
                value={chartData[chartData.length - 1]?.red_rate ?? '--'}
                suffix="%"
                valueStyle={{ fontSize: 16, color: '#fa8c16' }}
              />
            </Col>
          </Row>
        </div>
      )}

      {driftData && chartData.length === 0 && !driftLoading && (
        <Empty description={`暂无 "${selectedSector}" 的排名数据`} image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
    </div>
  )
}

// ============================================================
// 盘中上升 · 排名跃升 TOP5
// ============================================================

// IntradayDriftChart renders a sector's rank drift across the day's snapshots
// (morning → afternoon), where a lower rank number means stronger. Below it, the
// sector's capital-abnormal stocks (资金异动成分股) are always shown whenever they
// exist for the trade date — independent of whether intraday snapshot points exist.
function IntradayDriftChart({ data, loading, sectorName }) {
  const points = useMemo(() => (data?.points || []).map((p) => ({
    time: p.snapshot_time,
    rank: p.rank_pos,
  })), [data])

  // 资金异动成分股：后端只按 trade_date 过滤（与 snapshot_time 无关），
  // 这里按首次异动时刻排序（早→晚），与上方漂移图的时间轴呼应。
  const abnormalStocks = useMemo(() => {
    const list = (data?.abnormal_stocks || []).map((s) => ({
      ...s,
      firstTime: s.surge_times && s.surge_times.length > 0 ? s.surge_times[0] : null,
    }))
    list.sort((a, b) => (a.firstTime || '99:99').localeCompare(b.firstTime || '99:99'))
    return list
  }, [data])

  if (loading) return <Spin style={{ display: 'block', margin: '20px auto' }} />

  const hasPoints = points.length > 0
  const hasAbnormal = abnormalStocks.length > 0
  if (!data || (!hasPoints && !hasAbnormal)) {
    return <Empty description="暂无盘中数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
  }

  const allRanks = points.map((p) => p.rank).filter((r) => r != null)
  const minRank = hasPoints ? Math.min(...allRanks, 1) : 1
  const maxRank = hasPoints ? Math.max(...allRanks, 1) : 1
  const pad = Math.max(5, Math.round((maxRank - minRank) * 0.25))
  const domainMin = Math.max(1, minRank - pad)
  const domainMax = maxRank + pad

  const first = points[0]?.rank
  const last = points[points.length - 1]?.rank
  const rise = (first != null && last != null) ? first - last : null

  return (
    <div>
      {hasPoints ? (
        <>
          <div style={{ color: '#8c8c8c', fontSize: 12, marginBottom: 8 }}>
            📈 {sectorName} 盘中排名漂移（{points[0]?.time} → {points[points.length - 1]?.time}，排名越小越强）
          </div>
          <ResponsiveContainer width="100%" height={340}>
            <LineChart data={points}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" />
              <XAxis dataKey="time" tick={{ fill: '#8c8c8c', fontSize: 11 }} />
              <YAxis
                reversed
                domain={[domainMin, domainMax]}
                tick={{ fill: '#fa541c', fontSize: 11 }}
                label={{ value: '排名 (↓越小越强)', angle: -90, position: 'insideLeft', style: { fill: '#fa541c', fontSize: 10 } }}
              />
              <ReTooltip
                contentStyle={{ background: '#141414', border: '1px solid #333', borderRadius: 8 }}
                formatter={(value, name) => (name === 'rank' ? [`第 ${value} 名`, '排名'] : [value, name])}
              />
              <ReferenceLine y={5} stroke="#52c41a" strokeDasharray="4 4" />
              <ReferenceLine y={10} stroke="#faad14" strokeDasharray="4 4" />
              <Line
                type="monotone"
                dataKey="rank"
                stroke="#fa541c"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#fa541c' }}
                name="排名"
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
          <div style={{ marginTop: 12, display: 'flex', gap: 24, fontSize: 13, color: '#c9d1d9' }}>
            <span>早晨排名：<b style={{ color: '#1677ff' }}>{first ?? '--'}</b></span>
            <span>下午排名：<b style={{ color: '#fa8c16' }}>{last ?? '--'}</b></span>
            <span>
              净上升：
              <b style={{ color: rise != null && rise > 0 ? '#ff4d4f' : '#52c41a' }}>
                {rise != null && rise > 0 ? `+${rise}` : rise ?? '--'}
              </b> 位
            </span>
          </div>
        </>
      ) : (
        <span style={{ color: '#8c8c8c', fontSize: 12 }}>暂无盘中快照数据（仅显示当日资金异动成分股）</span>
      )}

      {/* 资金异动成分股 —— 只要 trade_date 相同就显示，与 snapshot_time 无关 */}
      <div style={{ marginTop: 16, borderTop: '1px solid #21262d', paddingTop: 12 }}>
        <div style={{ color: '#ff7875', fontSize: 12, fontWeight: 600, marginBottom: 10 }}>
          💥 资金异动成分股（{abnormalStocks.length}只 · 早→晚）
        </div>
        {abnormalStocks.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {abnormalStocks.map((st) => (
              <Tooltip
                key={st.symbol}
                title={`${st.symbol} ${st.name} · 爆量${st.vol_ratio.toFixed(2)}倍 · 脉冲${st.surge_count}次 · 单分+${st.max_surge_ret.toFixed(2)}% · 异动时刻 ${st.surge_times?.join('、') || '--'}`}
              >
                <span
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    padding: '3px 10px', borderRadius: 4, fontSize: 11, cursor: 'default',
                    background: 'rgba(255,77,79,0.10)', border: '1px solid rgba(255,77,79,0.28)',
                  }}
                >
                  {st.firstTime && <span style={{ color: '#ffa39e', fontSize: 10 }}>{st.firstTime}</span>}
                  <span style={{ color: '#fff', fontWeight: 600 }}>{st.name}</span>
                  <span style={{ color: '#ff7875', fontWeight: 700 }}>{st.vol_ratio.toFixed(2)}×</span>
                </span>
              </Tooltip>
            ))}
          </div>
        ) : (
          <span style={{ color: '#8c8c8c', fontSize: 12 }}>该板块今日暂无资金异动成分股</span>
        )}
      </div>
    </div>
  )
}

// IntradayDriftModal — a self-contained modal that loads and shows a sector's
// intraday (morning → afternoon) rank drift when opened. Any table on the page
// can reuse it by passing the clicked sector's name + source.
function IntradayDriftModal({ sectorName, source = 'sector_score', tradeDate, onClose }) {
  const [trigger, { data, isFetching }] = useLazyGetIntradayDriftQuery()

  useEffect(() => {
    if (sectorName) {
      trigger({ sector_name: sectorName, trade_date: tradeDate, source })
    }
  }, [sectorName, source, tradeDate, trigger])

  return (
    <Modal
      title={sectorName ? `「${sectorName}」盘中排名漂移` : '盘中排名漂移'}
      open={!!sectorName}
      onCancel={onClose}
      footer={null}
      width={760}
      destroyOnClose
    >
      <IntradayDriftChart data={data} loading={isFetching} sectorName={sectorName} />
    </Modal>
  )
}

// A clickable sector-name cell that opens the intraday drift modal.
function DriftLink({ children, onClick, style }) {
  return (
    <span
      onClick={onClick}
      title="点击查看盘中漂移图"
      style={{ cursor: 'pointer', ...style }}
    >
      {children}
    </span>
  )
}

function RisingSectorsPanel({ scores = [], breadths = [], tradeDate }) {
  const [triggerDrift, { data: driftData, isFetching: driftLoading }] = useLazyGetIntradayDriftQuery()
  const [selected, setSelected] = useState(null)

  const openDrift = (row) => {
    setSelected({ sector_name: row.sector_name, source: row.source })
    triggerDrift({ sector_name: row.sector_name, trade_date: tradeDate, source: row.source })
  }

  const columns = [
    { title: '板块', dataIndex: 'sector_name', key: 'sector_name', render: (v) => <span style={{ color: '#e6e6e6' }}>{v}</span> },
    { title: '早晨排名', dataIndex: 'morning_rank', key: 'morning_rank', width: 84, align: 'center', render: (v) => v ?? '--' },
    { title: '下午排名', dataIndex: 'afternoon_rank', key: 'afternoon_rank', width: 84, align: 'center', render: (v) => v ?? '--' },
    { title: '上升位次', dataIndex: 'rise', key: 'rise', width: 92, align: 'center', render: (v) => <Tag color="red">▲ {v}</Tag> },
  ]

  const renderTable = (list) => (
    <Table
      dataSource={list}
      rowKey={(r) => r.sector_name}
      size="small"
      pagination={false}
      onRow={(record) => ({
        onClick: () => openDrift(record),
        style: { cursor: 'pointer' },
      })}
      columns={columns}
    />
  )

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <div style={{ fontSize: 12, color: '#b37feb', marginBottom: 6, fontWeight: 600 }}>
            📊 评分排名 · stk_sector_scores
          </div>
          {scores.length > 0 ? renderTable(scores) : <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
        </Col>
        <Col xs={24} lg={12}>
          <div style={{ fontSize: 12, color: '#1677ff', marginBottom: 6, fontWeight: 600 }}>
            📈 宽度排名 · stk_sector_breadths
          </div>
          {breadths.length > 0 ? renderTable(breadths) : <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
        </Col>
      </Row>
      <Modal
        title={selected ? `「${selected.sector_name}」盘中排名漂移` : '盘中排名漂移'}
        open={!!selected}
        onCancel={() => setSelected(null)}
        footer={null}
        width={760}
        destroyOnClose
      >
        <IntradayDriftChart data={driftData} loading={driftLoading} sectorName={selected?.sector_name} />
      </Modal>
    </>
  )
}

function FallingSectorsPanel({ scores = [], breadths = [], tradeDate }) {
  const [triggerDrift, { data: driftData, isFetching: driftLoading }] = useLazyGetIntradayDriftQuery()
  const [selected, setSelected] = useState(null)

  const openDrift = (row) => {
    setSelected({ sector_name: row.sector_name, source: row.source })
    triggerDrift({ sector_name: row.sector_name, trade_date: tradeDate, source: row.source })
  }

  const columns = [
    { title: '板块', dataIndex: 'sector_name', key: 'sector_name', render: (v) => <span style={{ color: '#e6e6e6' }}>{v}</span> },
    { title: '早晨排名', dataIndex: 'morning_rank', key: 'morning_rank', width: 84, align: 'center', render: (v) => v ?? '--' },
    { title: '下午排名', dataIndex: 'afternoon_rank', key: 'afternoon_rank', width: 84, align: 'center', render: (v) => v ?? '--' },
    { title: '下降位次', dataIndex: 'fall', key: 'fall', width: 92, align: 'center', render: (v) => <Tag color="green">▼ {v}</Tag> },
  ]

  const renderTable = (list) => (
    <Table
      dataSource={list}
      rowKey={(r) => r.sector_name}
      size="small"
      pagination={false}
      onRow={(record) => ({
        onClick: () => openDrift(record),
        style: { cursor: 'pointer' },
      })}
      columns={columns}
    />
  )

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <div style={{ fontSize: 12, color: '#b37feb', marginBottom: 6, fontWeight: 600 }}>
            📉 评分排名 · stk_sector_scores
          </div>
          {scores.length > 0 ? renderTable(scores) : <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
        </Col>
        <Col xs={24} lg={12}>
          <div style={{ fontSize: 12, color: '#1677ff', marginBottom: 6, fontWeight: 600 }}>
            📉 宽度排名 · stk_sector_breadths
          </div>
          {breadths.length > 0 ? renderTable(breadths) : <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
        </Col>
      </Row>
      <Modal
        title={selected ? `「${selected.sector_name}」盘中排名漂移` : '盘中排名漂移'}
        open={!!selected}
        onCancel={() => setSelected(null)}
        footer={null}
        width={760}
        destroyOnClose
      >
        <IntradayDriftChart data={driftData} loading={driftLoading} sectorName={selected?.sector_name} />
      </Modal>
    </>
  )
}

// ============================================================
// Main Page Component
// ============================================================

// A compact per-card loading placeholder so each feature can render
// independently without blocking the rest of the page.
function CardLoading() {
  return <Spin style={{ display: 'block', margin: '24px auto' }} />
}

// ============================================================
// 板块综合评分构成说明（帮助弹窗）
// ============================================================

function ScoringTable({ data, valueTitle = '满分' }) {
  const columns = [
    { title: '评分项目', dataIndex: 'item', key: 'item', width: 150 },
    { title: valueTitle, dataIndex: 'max', key: 'max', width: 110, align: 'center', render: (v) => <b style={{ color: '#faad14' }}>{v}</b> },
    { title: '计算规则', dataIndex: 'rule', key: 'rule' },
  ]
  return <Table dataSource={data} columns={columns} rowKey="item" size="small" pagination={false} />
}

function ScoreHelpModal({ open, onClose }) {
  const dimensions = [
    { icon: '💰', name: '资金得分', score: '30分', color: '#ff7875', desc: '资金流入规模、流入比例、净流入状态' },
    { icon: '💎', name: '赚钱效应得分', score: '30分', color: '#ffd666', desc: '上涨股票比例、涨停数量、炸板情况' },
    { icon: '👑', name: '龙头强度得分', score: '20分', color: '#b37feb', desc: '成交额前五股票表现、涨停数量、成交额集中度' },
    { icon: '⚔️', name: '攻击得分', score: '10分', color: '#ff9c6e', desc: '板块内进入市场攻击日志的股票数量' },
    { icon: '🔁', name: '持续性得分', score: '10分', color: '#5cdbd3', desc: '前一交易日板块排名情况' },
  ]

  return (
    <Modal
      title={<span><QuestionCircleOutlined style={{ marginRight: 8, color: '#1677ff' }} /> 板块综合评分构成说明（满分 100 分）</span>}
      open={open}
      onCancel={onClose}
      footer={null}
      width={940}
      styles={{ body: { maxHeight: '72vh', overflowY: 'auto', paddingTop: 4 } }}
    >
      {/* 五大维度总览 */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {dimensions.map((d) => (
          <div
            key={d.name}
            style={{
              flex: '1 1 160px', minWidth: 150,
              background: 'rgba(255,255,255,0.03)', border: '1px solid #21262d',
              borderRadius: 8, padding: '12px 10px', textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 22 }}>{d.icon}</div>
            <div style={{ fontWeight: 700, color: '#e6e6e6', margin: '6px 0 2px', fontSize: 13 }}>{d.name}</div>
            <div style={{ color: d.color, fontWeight: 700, fontSize: 16 }}>{d.score}</div>
            <div style={{ fontSize: 11, color: '#8c8c8c', marginTop: 4, lineHeight: 1.5 }}>{d.desc}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 16, textAlign: 'center' }}>
        100 分 = 资金 30 + 赚钱效应 30 + 龙头强度 20 + 攻击 10 + 持续性 10
      </div>

      <Alert
        type="warning"
        showIcon
        message="⚠️ 实际计算与注释存在偏差"
        description={
          <span>
            代码注释标注合计 100 分，但赚钱效应得分实际最高可达 <b>35 分</b>（上涨比例 20 + 涨停 10 + 炸板 5），
            因此当前理论最高总分是 <b>105 分</b>，而非 100 分。另：<code>persistence_7d</code> 与 <code>is_leader</code> 是后续单独计算的指标，不直接参与 <code>total_score</code>。
          </span>
        }
        style={{ marginBottom: 20 }}
      />

      {/* 1. 资金得分 */}
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#e6e6e6', marginBottom: 8 }}>
          1. 资金得分 <span style={{ color: '#ff7875' }}>30 分</span>
        </div>
        <ScoringTable data={[
          { item: '净流入金额', max: 15, rule: '净流入金额 × 1.5，最高 15 分' },
          { item: '净流入比例', max: 10, rule: '净流入比例 × 1，最高 10 分' },
          { item: '正向流入奖励', max: 5, rule: '净流入金额大于 0 得 5 分' },
        ]} />
        <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 6, lineHeight: 1.6 }}>
          💡 理解：既看资金流入的绝对规模，也看流入比例。净流入金额为负时，前两项得 0，正向流入奖励也没有。
        </div>
      </div>

      {/* 2. 赚钱效应得分 */}
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#e6e6e6', marginBottom: 8 }}>
          2. 赚钱效应得分 <span style={{ color: '#ffd666' }}>30 分（实际最高 35 分）</span>
        </div>
        <ScoringTable data={[
          { item: '上涨股票比例', max: 20, rule: '上涨股票数 / 板块股票数 × 20' },
          { item: '涨停数量', max: 10, rule: '每只涨停股票 2 分，最高 10 分' },
          { item: '炸板情况', max: 5, rule: '5 × (1 - 炸板率)' },
        ]} />
        <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 6, lineHeight: 1.6 }}>
          ⚠️ 注意：实际最高可达 <b>35 分</b>（上涨比例 20 + 涨停 10 + 炸板 5），而非注释标注的 30 分。
          炸板率 = 触及涨停但收盘未封板数量 / 触及涨停数量，因此炸板越少，得分越高。
        </div>
      </div>

      {/* 3. 龙头强度得分 */}
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#e6e6e6', marginBottom: 8 }}>
          3. 龙头强度得分 <span style={{ color: '#b37feb' }}>20 分</span>
        </div>
        <ScoringTable valueTitle="分值" data={[
          { item: '核心股表现', max: '0 / 3 / 5', rule: '成交额前五股票平均涨幅 ≥0 得 3 分；≥3% 或 ≥5% 得 5 分；负数得 0' },
          { item: '涨停数量', max: '0 / 6 / 10', rule: '涨停数 ≥10 得 6 分；≥20 得 10 分' },
          { item: '成交额集中度', max: '1 / 3 / 5', rule: '前五成交额占板块总成交额 ≥15% 得 3 分；≥30% 得 5 分；否则 1 分' },
        ]} />
        <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 6, lineHeight: 1.6 }}>
          💡 注意：核心股平均涨幅达到 3% 和 5% 都是 5 分，并没有进一步加分。
        </div>
      </div>

      {/* 4. 攻击得分 */}
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#e6e6e6', marginBottom: 8 }}>
          4. 攻击得分 <span style={{ color: '#ff9c6e' }}>10 分</span>
        </div>
        <div style={{ background: '#141414', border: '1px solid #333', borderRadius: 8, padding: '10px 14px', marginBottom: 8 }}>
          <code style={{ color: '#ff9c6e', fontSize: 13 }}>
            attack_s = min(unique_group['symbol'].isin(attack_symbols).sum(), 10)
          </code>
        </div>
        <div style={{ fontSize: 12, color: '#c9d1d9', lineHeight: 1.7 }}>
          板块中有多少只股票出现在 <code>stk_market_attack_log</code> 当天的攻击日志中，就得多少分，最高 10 分。例如：
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          <Tag color="orange">3 只攻击股 → 3 分</Tag>
          <Tag color="orange">7 只攻击股 → 7 分</Tag>
          <Tag color="red">12 只攻击股 → 10 分</Tag>
        </div>
      </div>

      {/* 5. 持续性得分 */}
      <div style={{ marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#e6e6e6', marginBottom: 8 }}>
          5. 持续性得分 <span style={{ color: '#5cdbd3' }}>10 分</span>
        </div>
        <ScoringTable valueTitle="得分" data={[
          { item: '第 1 名', max: 10, rule: '前一交易日板块排名第 1 名' },
          { item: '第 2–3 名', max: 8, rule: '前一交易日板块排名第 2–3 名' },
          { item: '第 4 名及以后', max: 6, rule: '前一交易日板块排名第 4 名及以后' },
          { item: '没有历史排名', max: 5, rule: '没有前一交易日的排名记录' },
        ]} />
        <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 6, lineHeight: 1.6 }}>
          ⚠️ 注意：它不是连续几天排名靠前的评分，而只是根据<b>前一交易日</b>的排名给分。
        </div>
      </div>
    </Modal>
  )
}

export default function SectorSentimentPage() {
  const { data: latestDate } = useGetSectorSentimentLatestDateQuery()
  const [selectedDate, setSelectedDate] = useState(null)
  const queryDate = selectedDate || latestDate || undefined
  const [driftTarget, setDriftTarget] = useState(null)
  const [helpOpen, setHelpOpen] = useState(false)

  // Each feature is loaded by its own API and rendered as soon as its data
  // arrives — no single slow endpoint blocks the whole page.
  const { data: divergence, isFetching: divergenceLoading } = useGetSectorDivergenceQuery(queryDate, { skip: !queryDate })
  const { data: consistentStrength, isFetching: consistentLoading } = useGetConsistentStrengthQuery(queryDate, { skip: !queryDate })
  const { data: climbingSectors = [], isFetching: climbingLoading } = useGetClimbingSectorsQuery(queryDate, { skip: !queryDate })
  const { data: newFaces = [], isFetching: newFacesLoading } = useGetNewFacesQuery(queryDate, { skip: !queryDate })
  const { data: iceRecovery = [], isFetching: iceLoading } = useGetIceRecoveryQuery(queryDate, { skip: !queryDate })
  const { data: concentration = [], isFetching: concentrationLoading } = useGetConcentrationQuery(queryDate, { skip: !queryDate })
  const { data: topSectorsData, isFetching: topSectorsLoading } = useGetTopSectorsQuery(queryDate, { skip: !queryDate })
  const { data: topRisingData, isFetching: risingLoading } = useGetTopRisingSectorsQuery(queryDate, { skip: !queryDate })
  const { data: topFallingData, isFetching: fallingLoading } = useGetTopFallingSectorsQuery(queryDate, { skip: !queryDate })

  // 连强信号 returns a single merged list tagged by source; split it for the
  // two side-by-side tables.
  const consistentScores = (consistentStrength || []).filter((it) => it.source === 'sector_score')
  const consistentBreadths = (consistentStrength || []).filter((it) => it.source === 'sector_breadth')
  const topScores = topSectorsData?.top_scores || []
  const topBreadths = topSectorsData?.top_breadths || []
  const topRisingScores = topRisingData?.scores || []
  const topRisingBreadths = topRisingData?.breadths || []
  const topFallingScores = topFallingData?.scores || []
  const topFallingBreadths = topFallingData?.breadths || []

  // 成交额占比分位数漂移图的板块列表 — 提升到页面级，让 Top-10 表格点击排名时
  // 也能往漂移图里加板块。
  const [driftSectors, setDriftSectors] = useState([])
  const driftInitRef = useRef(false)
  useEffect(() => {
    if (!driftInitRef.current && topScores[0]?.sector_name) {
      driftInitRef.current = true
      setDriftSectors([topScores[0].sector_name])
    }
  }, [topScores])
  const addDriftSector = (name) => {
    if (!name) return
    setDriftSectors((prev) => (prev.includes(name) ? prev : [...prev, name]))
  }
  const removeDriftSector = (name) => setDriftSectors((prev) => prev.filter((s) => s !== name))

  return (
    <div style={{ padding: '16px 20px' }}>
      {/* Page header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 16, flexWrap: 'wrap', gap: 8,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>📊 板块情绪</h2>
          <DatePicker
            value={selectedDate ? dayjs(selectedDate) : null}
            onChange={(d) => setSelectedDate(d ? d.format('YYYY-MM-DD') : null)}
            placeholder={latestDate || '选择日期'}
            allowClear={true}
            format="YYYY-MM-DD"
            style={{ width: 150 }}
          />
          {!selectedDate && latestDate && <Tag color="processing">{dayjs(latestDate).format('YYYY-MM-DD')} (最新)</Tag>}
          {selectedDate && <Tag color="purple">{dayjs(selectedDate).format('YYYY-MM-DD')}</Tag>}
        </div>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: '#8c8c8c' }}>
            <FireOutlined style={{ color: '#fa8c16' }} /> 连强: {consistentScores.length + consistentBreadths.length}个
          </span>
          <span style={{ fontSize: 12, color: '#8c8c8c' }}>
            <RocketOutlined style={{ color: '#b37feb' }} /> 新面孔: {newFaces.length}个
          </span>
          <span style={{ fontSize: 12, color: '#8c8c8c' }}>
            <ThunderboltOutlined style={{ color: '#1677ff' }} /> 破冰: {iceRecovery.length}个
          </span>
          <span style={{ fontSize: 12, color: '#8c8c8c' }}>
            <TrophyOutlined style={{ color: '#faad14' }} /> 大兵团: {concentration.length}个
          </span>
          <Button
            size="small"
            type="text"
            icon={<QuestionCircleOutlined />}
            onClick={() => setHelpOpen(true)}
            title="查看板块综合评分构成"
          >
            帮助
          </Button>
        </div>
      </div>

      {/* =========================================== */}
      {/* TOP: 背离信号 (天平) */}
      {/* =========================================== */}
      <Card
        title={
          <span>
            <DashboardOutlined style={{ marginRight: 8, color: '#1677ff' }} />
            背离信号 · 情绪天平
            <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
              宽基 vs 行业红盘率对比 — 定当日操作总基调
            </span>
          </span>
        }
        style={{ marginBottom: 16 }}
        styles={{ header: { borderBottom: '1px solid #21262d' } }}
      >
        {divergenceLoading ? <CardLoading /> : <DivergencePanel divergence={divergence} />}
      </Card>

      {/* 成交额占比分位数漂移 (amount_ratio quantile drift) */}
      <AmountRatioDriftPanel queryDate={queryDate} selectedSectors={driftSectors} onAdd={addDriftSector} onRemove={removeDriftSector} />

      {/* Top-10 Leaderboards: Scores (Left) + Breadths (Right) */}
      {topSectorsLoading ? (
        <Card size="small" style={{ marginBottom: 16 }}>
          <CardLoading />
        </Card>
      ) : (topScores.length > 0 || topBreadths.length > 0) ? (
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} lg={12}>
            <Card
              title={<span style={{ color: '#b37feb' }}>📊 评分排名 Top 10</span>}
              size="small"
              styles={{ header: { borderBottom: '1px solid #21262d', background: 'rgba(179,127,235,0.04)' } }}
            >
              {topScores.length > 0 ? (
                <Table
                  dataSource={topScores}
                  rowKey="sector_name"
                  size="small"
                  pagination={{ pageSize: 10, showSizeChanger: false, size: 'small' }}
                  columns={[
                    { title: '#', dataIndex: 'rank_pos', key: 'rank_pos', width: 40, align: 'center', render: (r, record) => (
                      <Tooltip title="点击添加到成交额占比分位数漂移图">
                        <Tag color="purple" style={{ cursor: 'pointer' }} onClick={() => addDriftSector(record.sector_name)}>{r}</Tag>
                      </Tooltip>
                    ) },
                    { title: '板块', dataIndex: 'sector_name', key: 'sector_name', render: (name) => <DriftLink onClick={() => setDriftTarget({ sector_name: name, source: 'sector_score' })}>{name}</DriftLink> },
                    { title: '龙头', dataIndex: 'top_stock', key: 'top_stock', width: 100, render: (v) => <span style={{ color: '#b37feb' }}>{v || '--'}</span> },
                    {
                      title: '总分', dataIndex: 'score', key: 'score', width: 60, align: 'right', render: (v, record) => (
                        <Tooltip
                          title={
                            <div style={{ lineHeight: 1.9 }}>
                              <div>💰 资金得分：<b>{record.money_score?.toFixed(1) ?? '--'}</b> / 30</div>
                              <div>💎 赚钱效应得分：<b>{record.profit_score?.toFixed(1) ?? '--'}</b> / 30</div>
                              <div>👑 龙头强度得分：<b>{record.leader_score?.toFixed(1) ?? '--'}</b> / 20</div>
                              <div>⚔️ 攻击得分：<b>{record.attack_score?.toFixed(1) ?? '--'}</b> / 10</div>
                              <div>🔁 持续性得分：<b>{record.continuity_score?.toFixed(1) ?? '--'}</b> / 10</div>
                            </div>
                          }
                        >
                          <span style={{ cursor: 'help' }}>{v?.toFixed(1)}</span>
                        </Tooltip>
                      )
                    },
                    { title: '平均涨跌', dataIndex: 'avg_pct_change', key: 'avg_pct_change', width: 74, align: 'right', render: (v) => <span style={{ color: v >= 0 ? '#ff4d4f' : '#52c41a', fontWeight: 500 }}>{v > 0 ? '+' : ''}{v?.toFixed(2)}%</span> },
                  ]}
                />
              ) : <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card
              title={<span style={{ color: '#1677ff' }}>📈 宽度排名 Top 10</span>}
              size="small"
              styles={{ header: { borderBottom: '1px solid #21262d', background: 'rgba(22,119,255,0.04)' } }}
            >
              {topBreadths.length > 0 ? (
                <Table
                  dataSource={topBreadths}
                  rowKey="sector_name"
                  size="small"
                  pagination={{ pageSize: 10, showSizeChanger: false, size: 'small' }}
                  columns={[
                    { title: '#', dataIndex: 'rank_pos', key: 'rank_pos', width: 40, align: 'center', render: (r, record) => (
                      <Tooltip title="点击添加到成交额占比分位数漂移图">
                        <Tag color="blue" style={{ cursor: 'pointer' }} onClick={() => addDriftSector(record.sector_name)}>{r}</Tag>
                      </Tooltip>
                    ) },
                    { title: '板块', dataIndex: 'sector_name', key: 'sector_name', render: (name) => <DriftLink onClick={() => setDriftTarget({ sector_name: name, source: 'sector_breadth' })}>{name}</DriftLink> },
                    { title: '龙头', dataIndex: 'top_stock', key: 'top_stock', width: 100, render: (v) => <span style={{ color: '#91caff' }}>{v || '--'}</span> },
                    { title: '红盘率', dataIndex: 'score', key: 'score', width: 60, align: 'right', render: (v) => `${v?.toFixed(1)}%` },
                    {
                      title: '金额占比分位',
                      dataIndex: 'amount_ratio_quantile',
                      key: 'amount_ratio_quantile',
                      width: 125,
                      align: 'right',
                      sorter: (a, b) => (a.amount_ratio_quantile ?? -1) - (b.amount_ratio_quantile ?? -1),
                      render: (v, record) => {
                        if (v == null) return <span style={{ color: '#8c8c8c' }}>--</span>
                        const color = v >= 90 ? '#ff4d4f' : v >= 75 ? '#faad14' : '#91caff'
                        return (
                          <Tooltip title={`成交额占全市场比例：${record.amount_ratio != null ? record.amount_ratio.toFixed(2) : '--'}%`}>
                            <span style={{ color, fontWeight: 500, cursor: 'help' }}>{v.toFixed(1)}%</span>
                          </Tooltip>
                        )
                      },
                    },
                  ]}
                />
              ) : <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
            </Card>
          </Col>
        </Row>
      ) : null}

      {/* =========================================== */}
      {/* 盘中上升 · 排名跃升 TOP5 */}
      {/* =========================================== */}
      <Card
        title={
          <span>
            <RiseOutlined style={{ marginRight: 8, color: '#fa541c' }} />
            盘中上升 · 排名跃升 TOP5
            <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
              从早晨到下午排名上升最多的板块（点击查看盘中漂移图）
            </span>
          </span>
        }
        style={{ marginBottom: 16 }}
        styles={{
          header: {
            borderBottom: '1px solid #21262d',
            background: 'linear-gradient(90deg, rgba(250,84,28,0.06) 0%, rgba(250,173,20,0.04) 100%)',
          },
        }}
      >
        {risingLoading ? (
          <CardLoading />
        ) : topRisingScores.length > 0 || topRisingBreadths.length > 0 ? (
          <RisingSectorsPanel scores={topRisingScores} breadths={topRisingBreadths} tradeDate={queryDate} />
        ) : (
          <Empty description="今日暂无盘中排名上升的板块" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        )}
      </Card>

      {/* =========================================== */}
      {/* 盘中下降 · 排名下降 TOP5 */}
      {/* =========================================== */}
      <Card
        title={
          <span>
            <FallOutlined style={{ marginRight: 8, color: '#52c41a' }} />
            盘中下降 · 排名下降 TOP5
            <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
              从早晨到下午排名下降最多的板块（点击查看盘中漂移图）
            </span>
          </span>
        }
        style={{ marginBottom: 16 }}
        styles={{
          header: {
            borderBottom: '1px solid #21262d',
            background: 'linear-gradient(90deg, rgba(82,196,26,0.06) 0%, rgba(19,194,194,0.04) 100%)',
          },
        }}
      >
        {fallingLoading ? (
          <CardLoading />
        ) : topFallingScores.length > 0 || topFallingBreadths.length > 0 ? (
          <FallingSectorsPanel scores={topFallingScores} breadths={topFallingBreadths} tradeDate={queryDate} />
        ) : (
          <Empty description="今日暂无盘中排名下降的板块" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        )}
      </Card>

      {/* =========================================== */}
      {/* 连强信号 (火苗) */}
      {/* =========================================== */}
      <Card
        title={
          <span>
            <FireOutlined style={{ marginRight: 8, color: '#fa8c16' }} />
            连强信号 · 寻找领头羊
            <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
              过去7天≥3天排名前15
            </span>
          </span>
        }
        style={{ marginBottom: 16 }}
        styles={{ header: { borderBottom: '1px solid #21262d' } }}
      >
        {consistentLoading ? <CardLoading /> : <ConsistentStrengthPanel scores={consistentScores} breadths={consistentBreadths} tradeDate={queryDate} />}
      </Card>

      {/* =========================================== */}
      {/* 暗线挖掘 */}
      {/* =========================================== */}
      <Card
        title={
          <span>
            <EyeOutlined style={{ marginRight: 8, color: '#13c2c2' }} />
            暗线挖掘 · 二梯队爬坡
            <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
              11-30名区间连续3天排名攀升
            </span>
          </span>
        }
        style={{ marginBottom: 16 }}
        styles={{
          header: {
            borderBottom: '1px solid #21262d',
            background: 'linear-gradient(90deg, rgba(19,194,194,0.06) 0%, rgba(82,196,26,0.04) 100%)',
          },
        }}
      >
        {climbingLoading ? <CardLoading /> : <ClimbingSectorsPanel data={climbingSectors} tradeDate={queryDate} />}
      </Card>

      {/* =========================================== */}
      {/* 新面孔信号 (火箭) */}
      {/* =========================================== */}
      <Card
        title={
          <span>
            <RocketOutlined style={{ marginRight: 8, color: '#b37feb' }} />
            新面孔信号 · 捕捉黑马
            <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
              近5天均30名外→今日冲进前10
            </span>
          </span>
        }
        style={{ marginBottom: 16 }}
        styles={{ header: { borderBottom: '1px solid #21262d' } }}
      >
        {newFacesLoading ? <CardLoading /> : <NewFacesPanel data={newFaces} tradeDate={queryDate} />}
      </Card>

      {/* =========================================== */}
      {/* BOTTOM: 冰点回升信号 (破冰) */}
      {/* =========================================== */}
      <Card
        title={
          <span>
            <ThunderboltOutlined style={{ marginRight: 8, color: '#1677ff' }} />
            冰点回升信号 · 苦尽甘来
            <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
              前5日极度低迷(&lt;25%)，今日集体爆发(&ge;80%)
            </span>
          </span>
        }
        style={{ marginBottom: 16 }}
        styles={{
          header: {
            borderBottom: '1px solid #21262d',
            background: 'linear-gradient(90deg, rgba(22,119,255,0.06) 0%, rgba(82,196,26,0.04) 100%)',
          },
        }}
      >
        {iceLoading ? <CardLoading /> : <IceRecoveryPanel data={iceRecovery} tradeDate={queryDate} />}
      </Card>

      {/* =========================================== */}
      {/* BOTTOM: 资金抱团度 */}
      {/* =========================================== */}
      <Card
        title={
          <span>
            <TrophyOutlined style={{ marginRight: 8, color: '#faad14' }} />
            资金抱团度 · 大兵团作战
            <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
              成分股≥20只且红盘率≥85%的"真共振"板块
            </span>
          </span>
        }
        styles={{ header: { borderBottom: '1px solid #21262d' } }}
      >
        {concentrationLoading ? <CardLoading /> : <ConcentrationPanel data={concentration} tradeDate={queryDate} />}
      </Card>



      {/* =========================================== */}
      {/* Sector Rank Drift */}
      {/* =========================================== */}
      <Card
        title={
          <span>
            <RiseOutlined style={{ marginRight: 8, color: '#1677ff' }} />
            板块排名漂移图
            <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8, fontWeight: 400 }}>
              输入板块名称，查看近30日排名变化趋势
            </span>
          </span>
        }
        style={{ marginTop: 16 }}
        styles={{ header: { borderBottom: '1px solid #21262d' } }}
      >
        <SectorDriftPanel />
      </Card>

      {/* Legend */}
      <div style={{
        display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 24,
        padding: '12px 16px', background: 'rgba(255,255,255,0.02)',
        borderRadius: 8, border: '1px solid #21262d',
        fontSize: 12, color: '#8c8c8c',
      }}>
        <span><FireOutlined style={{ color: '#fa8c16' }} /> 火苗=连强天数</span>
        <span><RocketOutlined style={{ color: '#b37feb' }} /> 火箭=位次跃升</span>
        <span><ThunderboltOutlined style={{ color: '#1677ff' }} /> 破冰=冰点反转</span>
        <span><TrophyOutlined style={{ color: '#faad14' }} /> 大兵团=权重共振</span>
        <span><DashboardOutlined style={{ color: '#1677ff' }} /> 天平=背离监测</span>
      </div>

      {/* Intraday drift modal for the Top-10 leaderboards */}
      <IntradayDriftModal
        sectorName={driftTarget?.sector_name}
        source={driftTarget?.source}
        tradeDate={queryDate}
        onClose={() => setDriftTarget(null)}
      />

      {/* 板块综合评分构成说明 */}
      <ScoreHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}
