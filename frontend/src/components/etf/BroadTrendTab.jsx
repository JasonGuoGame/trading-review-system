import { Card, Col, Empty, Popover, Row, Spin, Table, Tag, Typography } from 'antd'
import { QuestionCircleOutlined } from '@ant-design/icons'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useGetEtfCapitalMonitorQuery } from '../../app/api'
import StatCard from './StatCard'
import { UP, DOWN, NEUTRAL, pctColor, fmtPctColored, fmtAmount } from './format'

const { Text } = Typography

// 成交额异常程度 AR = 当日成交额 / 前20日均值（不含当日），按阈值分为 5 档。
const AR_LEVELS = [
  { label: '< 0.8', desc: '成交清淡', color: DOWN },
  { label: '0.8 ~ 1.2', desc: '正常', color: NEUTRAL },
  { label: '1.2 ~ 1.5', desc: '成交活跃', color: '#fa8c16' },
  { label: '1.5 ~ 2.0', desc: '明显放量', color: UP },
  { label: '> 2.0', desc: '极端放量', color: '#cf1322' },
]

const ratioColor = (v) => {
  if (v >= 2) return '#cf1322'
  if (v >= 1.5) return UP
  if (v >= 1.2) return '#fa8c16'
  if (v >= 0.8) return NEUTRAL
  return DOWN
}

const ArHelp = () => (
  <Popover
    title="成交额异常程度 AR"
    content={
      <div style={{ maxWidth: 260 }}>
        <div style={{ marginBottom: 6, color: '#c9d1d9' }}>
          公式：<code style={{ color: '#faad14' }}>AR = Amount / MA20(Amount)</code>
        </div>
        <div style={{ fontSize: 12, color: '#8b949e', marginBottom: 8 }}>
          当日成交额 ÷ 前 20 个交易日成交额均值（不含当日）
        </div>
        <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', padding: '4px 8px', borderBottom: '1px solid #30363d', color: '#8b949e' }}>AR 值</th>
              <th style={{ textAlign: 'left', padding: '4px 8px', borderBottom: '1px solid #30363d', color: '#8b949e' }}>含义</th>
            </tr>
          </thead>
          <tbody>
            {AR_LEVELS.map((l) => (
              <tr key={l.label}>
                <td style={{ padding: '3px 8px', borderBottom: '1px solid #21262d', color: '#c9d1d9' }}>{l.label}</td>
                <td style={{ padding: '3px 8px', borderBottom: '1px solid #21262d', color: l.color }}>{l.desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    }
  >
    <QuestionCircleOutlined style={{ color: '#8b949e', marginLeft: 4, fontSize: 12, cursor: 'help' }} />
  </Popover>
)

// 收盘位置 CP 的阈值色(与异动个股 drawer 一致)。
const closePosColor = (v) => (v > 0.6 ? UP : v < 0.3 ? DOWN : NEUTRAL)

// 信号关键字配色: 承接/放量/上涨 → 红, 卖压/萎缩/流出 → 绿, 不足 → 灰, 其余 → 中性。
const signalColor = (desc, code) => {
  const s = `${desc || ''} ${code || ''}`
  if (/承接|放量|上涨|流入|强势/.test(s)) return UP
  if (/卖压|萎缩|流出|撤退|弱势/.test(s)) return DOWN
  if (/不足/.test(s)) return '#6e7681'
  return NEUTRAL
}

const signalTagColor = (s) => {
  const t = s || ''
  if (/承接|放量|强势/.test(t)) return 'red'
  if (/卖压|萎缩|流出|弱势/.test(t)) return 'green'
  if (/正常|平衡/.test(t)) return 'blue'
  return 'default'
}

const BroadTrendTab = ({ tradeDate, onOpenDetail }) => {
  const { data, isLoading } = useGetEtfCapitalMonitorQuery({ trade_date: tradeDate }, { skip: !tradeDate })

  if (isLoading) return <div style={{ textAlign: 'center', padding: 60 }}><Spin /></div>
  if (!data) return <Empty description="暂无数据" style={{ padding: 60 }} />

  const market = data.market || {}
  const history = data.market_history || []
  const etfs = data.etfs || []

  const columns = [
    {
      title: '名称/代码',
      dataIndex: 'name',
      fixed: 'left',
      width: 200,
      render: (v, r) => (
        <span>
          <span style={{ color: '#fff' }}><strong>{v}</strong></span>
          {r.is_core && <Tag color="gold" style={{ marginLeft: 6, fontSize: 10 }}>核心</Tag>}
          <span style={{ color: '#8b949e', fontSize: 11, display: 'block' }}>{r.symbol}</span>
        </span>
      ),
    },
    {
      title: '指数组',
      dataIndex: 'index_group',
      width: 90,
      render: (v) => <Text style={{ color: '#c9d1d9' }}>{v || '-'}</Text>,
    },
    {
      title: '成交额',
      dataIndex: 'amount',
      width: 100,
      sorter: (a, b) => a.amount - b.amount,
      render: (v, r) => (
        <span>
          <Text style={{ color: '#faad14', fontWeight: 600 }}>{fmtAmount(v)}</Text>
          <Text type="secondary" style={{ fontSize: 10, display: 'block' }}>MA20 {fmtAmount(r.amount_ma20)}</Text>
        </span>
      ),
    },
    {
      title: <span>AR<ArHelp /></span>,
      dataIndex: 'amount_ratio',
      width: 70,
      sorter: (a, b) => a.amount_ratio - b.amount_ratio,
      render: (v) => <span style={{ color: ratioColor(v), fontWeight: 600 }}>{v != null ? v.toFixed(2) : '--'}</span>,
    },
    {
      title: '涨跌幅',
      dataIndex: 'change_pct',
      width: 80,
      sorter: (a, b) => a.change_pct - b.change_pct,
      render: (v) => fmtPctColored(v),
    },
    {
      title: '收盘位置',
      dataIndex: 'close_position',
      width: 90,
      sorter: (a, b) => a.close_position - b.close_position,
      render: (v) => (
        <span style={{ color: closePosColor(v) }}>{v != null ? `${(v * 100).toFixed(0)}%` : '--'}</span>
      ),
    },
    {
      title: '相对强弱',
      dataIndex: 'relative_strength',
      width: 90,
      sorter: (a, b) => a.relative_strength - b.relative_strength,
      render: (v) => <span style={{ color: pctColor(v), fontWeight: 600 }}>{v != null ? `${v > 0 ? '+' : ''}${v.toFixed(2)}%` : '--'}</span>,
    },
    {
      title: '承接分',
      dataIndex: 'support_score',
      width: 80,
      sorter: (a, b) => a.support_score - b.support_score,
      render: (v) => <span style={{ color: UP, fontWeight: 600 }}>{v != null ? Math.round(v) : '--'}</span>,
    },
    {
      title: '卖压分',
      dataIndex: 'sell_pressure_score',
      width: 80,
      sorter: (a, b) => a.sell_pressure_score - b.sell_pressure_score,
      render: (v) => <span style={{ color: DOWN, fontWeight: 600 }}>{v != null ? Math.round(v) : '--'}</span>,
    },
    {
      title: '信号',
      dataIndex: 'signal_desc',
      width: 130,
      render: (v, r) => (
        <span>
          <Tag color={signalTagColor(v)} style={{ marginRight: 0 }}>{v || r.signal_code || '-'}</Tag>
          {r.signal_code && <Text type="secondary" style={{ fontSize: 10, display: 'block' }}>{r.signal_code}</Text>}
        </span>
      ),
    },
  ]

  const chartData = history.map((h) => ({
    date: h.trade_date?.slice(5),
    trade_date: h.trade_date,
    承接强度: h.support_score,
    卖压强度: h.sell_pressure_score,
  }))

  return (
    <div>
      <Card title="市场资金行为汇总" size="small" style={{ marginBottom: 16 }}>
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <StatCard
              label="承接强度"
              value={market.support_score != null ? market.support_score.toFixed(0) : '--'}
              suffix="分"
              color={UP}
              sub="0–100 评分"
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <StatCard
              label="卖压强度"
              value={market.sell_pressure_score != null ? market.sell_pressure_score.toFixed(0) : '--'}
              suffix="分"
              color={DOWN}
              sub="0–100 评分"
            />
          </Col>
          <Col xs={24} lg={12}>
            <div style={{
              background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '14px 16px',
              border: '1px solid rgba(255,255,255,0.06)', height: '100%',
            }}>
              <div style={{ fontSize: 11, color: '#8b949e', marginBottom: 8 }}>市场信号</div>
              <div>
                <Tag color={signalTagColor(market.market_signal)} style={{ fontSize: 14, padding: '2px 10px' }}>
                  {market.market_signal || '--'}
                </Tag>
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>{market.market_description || ''}</Text>
            </div>
          </Col>
        </Row>
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={12} sm={8} lg={4}><StatCard label="监控宽基ETF" value={market.etf_count ?? '--'} suffix="只" /></Col>
          <Col xs={12} sm={8} lg={4}><StatCard label="活跃指数组" value={market.active_index_count ?? '--'} suffix="组" /></Col>
          <Col xs={12} sm={8} lg={4}><StatCard label="异常放量" value={market.abnormal_volume_count ?? '--'} suffix="只" color={UP} /></Col>
          <Col xs={12} sm={8} lg={4}><StatCard label="承接个股" value={market.support_count ?? '--'} suffix="只" color={UP} /></Col>
          <Col xs={12} sm={8} lg={4}><StatCard label="卖压个股" value={market.sell_pressure_count ?? '--'} suffix="只" color={DOWN} /></Col>
        </Row>
      </Card>

      <Card title="市场情绪趋势（承接强度 vs 卖压强度，近 30 个交易日）" size="small" style={{ marginBottom: 16 }}>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <CartesianGrid stroke="#30363d" strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fill: '#8b949e', fontSize: 11 }} />
            <YAxis domain={[0, 100]} tick={{ fill: '#8b949e', fontSize: 11 }} />
            <Tooltip
              contentStyle={{ background: '#141414', border: '1px solid #333', borderRadius: 8 }}
              labelStyle={{ color: '#c9d1d9' }}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.trade_date}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="承接强度" stroke={UP} strokeWidth={2} dot={false} connectNulls />
            <Line type="monotone" dataKey="卖压强度" stroke="#ffffff" strokeWidth={2} dot={false} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </Card>

      <Card title="宽基ETF资金行为明细" size="small">
        <Table
          dataSource={etfs}
          rowKey="symbol"
          size="small"
          columns={columns}
          pagination={false}
          scroll={{ x: 1020 }}
          onRow={(r) => ({ onClick: () => onOpenDetail && onOpenDetail(r.symbol), style: { cursor: 'pointer' } })}
        />
      </Card>
    </div>
  )
}

export default BroadTrendTab
