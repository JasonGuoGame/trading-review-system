import { Button, DatePicker, Empty, Select, Slider, Spin, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useGetRelativeRotationLatestDateQuery,
  useGetRelativeRotationQuery,
  useGetRelativeRotationSectorsQuery,
} from '../app/api';

const { Title, Text } = Typography;

// 板块身份色（固定分类色序；红/绿留给涨跌环，不用于板块身份）
const PALETTE = [
  '#38bdf8', '#f472b6', '#a78bfa', '#fb923c', '#facc15', '#34d399',
  '#60a5fa', '#e879f9', '#2dd4bf', '#fbbf24', '#818cf8', '#fb7185',
  '#93c5fd', '#c084fc', '#fda4af', '#a3e635',
];

const UP = '#ef4444';
const DOWN = '#22c55e';

// 四象限语义（对应资金势能漂移）
function getStatus(p, prev) {
  if (p.x >= 0 && p.y >= 0) {
    // 主升黄金区：若加速度已拐头向下 → 降速预警
    if (prev && p.y < prev.y) return { text: '↘ 降速预警', cls: 'warn', q: 'I' };
    return { text: '↗ 主升加速', cls: 'up', q: 'I' };
  }
  if (p.x >= 0 && p.y < 0) return { text: '⚠️ 势能衰减', cls: 'warn', q: 'IV' };
  if (p.x < 0 && p.y >= 0) return { text: '🌱 黎明潜伏', cls: 'seed', q: 'II' };
  return { text: '🧊 缩量退潮', cls: 'down', q: 'III' };
}

const statusColor = (cls) => ({ up: '#f87171', warn: '#fbbf24', seed: '#34d399', down: '#94a3b8' }[cls] || '#94a3b8');

const pctColor = (v) => (v >= 0 ? '#f87171' : '#4ade80');
const pctText = (v) => `${v >= 0 ? '+' : ''}${(v ?? 0).toFixed(2)}%`;

// 跨 tab 切换持久化（localStorage），让页面卸载后仍保留用户选择
function usePersistedState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? initial : JSON.parse(raw);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage errors (private mode / quota)
    }
  }, [key, value]);
  return [value, setValue];
}

export default function RelativeRotationPage() {
  const [selectedDate, setSelectedDate] = useState(() => {
    try {
      const s = localStorage.getItem('rr-date');
      return s ? dayjs(s) : null;
    } catch {
      return null;
    }
  });
  const [selectedSectors, setSelectedSectors] = usePersistedState('rr-sectors', []);
  const [tailLen, setTailLen] = usePersistedState('rr-tail', 10);
  const [speed, setSpeed] = usePersistedState('rr-speed', 1);
  const [currentDay, setCurrentDay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(-1);
  const [hidden, setHidden] = usePersistedState('rr-hidden', {}); // sector_name -> true (隐藏拖尾)

  useEffect(() => {
    try {
      if (selectedDate) localStorage.setItem('rr-date', selectedDate.format('YYYY-MM-DD'));
      else localStorage.removeItem('rr-date');
    } catch {
      // ignore storage errors
    }
  }, [selectedDate]);

  const { data: latestDate } = useGetRelativeRotationLatestDateQuery();
  const { data: sectorOptions } = useGetRelativeRotationSectorsQuery();
  useEffect(() => {
    if (latestDate && !selectedDate) setSelectedDate(dayjs(latestDate));
  }, [latestDate, selectedDate]);

  const dateStr = selectedDate ? selectedDate.format('YYYY-MM-DD') : undefined;
  const { data, isFetching } = useGetRelativeRotationQuery(
    { trade_date: dateStr, days: 25, sectors: selectedSectors.join(',') },
    { skip: !dateStr || selectedSectors.length === 0 },
  );

  // 新增/移除板块期间保留上一帧数据，让旧画面留在原地，仅叠加 loading 遮罩
  const [prevData, setPrevData] = useState(null);
  useEffect(() => {
    if (data) setPrevData(data);
  }, [data]);

  const effectiveData = data ?? prevData;

  const dates = useMemo(() => (Array.isArray(effectiveData?.dates) ? effectiveData.dates : []), [effectiveData]);
  const sectors = useMemo(
    () => (Array.isArray(effectiveData?.sectors) ? effectiveData.sectors : []).map((s, i) => ({ ...s, color: PALETTE[i % PALETTE.length] })),
    [effectiveData],
  );
  const nDays = dates.length;

  // 数据就绪后定位到最新一天
  useEffect(() => {
    if (nDays > 0) setCurrentDay(nDays - 1);
  }, [nDays]);

  // 拖尾长度不能超过可用天数
  const effTail = Math.min(tailLen, Math.max(4, nDays));

  // 播放轮动（速度按倍率缩放：0.5x/1x/1.5x/2x）
  useEffect(() => {
    if (!playing || nDays <= 1) return;
    const t = setInterval(() => {
      setCurrentDay((c) => {
        if (c + 1 >= nDays - 1) {
          setPlaying(false);
          return nDays - 1;
        }
        return c + 1;
      });
    }, Math.round(380 / speed));
    return () => clearInterval(t);
  }, [playing, nDays, speed]);

  // 动态坐标范围（对称，含余量）
  const range = useMemo(() => {
    let m = 0.02;
    sectors.forEach((s) => s.points.forEach((p) => { m = Math.max(m, Math.abs(p.x), Math.abs(p.y)); }));
    return m * 1.15;
  }, [sectors]);

  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const tooltipRef = useRef(null);

  const draw = useCallback(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w === 0 || h === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = 46;
    const toX = (x) => pad + ((x + range) / (2 * range)) * (w - 2 * pad);
    const toY = (y) => h - pad - ((y + range) / (2 * range)) * (h - 2 * pad);
    const cx = toX(0);
    const cy = toY(0);

    ctx.clearRect(0, 0, w, h);

    // 四象限底色
    ctx.fillStyle = 'rgba(239, 68, 68, 0.055)';  ctx.fillRect(cx, pad, w - pad - cx, cy - pad);       // I
    ctx.fillStyle = 'rgba(16, 185, 129, 0.055)'; ctx.fillRect(pad, pad, cx - pad, cy - pad);          // II
    ctx.fillStyle = 'rgba(59, 130, 246, 0.045)'; ctx.fillRect(pad, cy, cx - pad, h - pad - cy);       // III
    ctx.fillStyle = 'rgba(245, 158, 11, 0.055)'; ctx.fillRect(cx, cy, w - pad - cx, h - pad - cy);    // IV

    // 网格
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    [-0.5, 0.5].forEach((v) => {
      ctx.beginPath(); ctx.moveTo(toX(v), pad); ctx.lineTo(toX(v), h - pad); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad, toY(v)); ctx.lineTo(w - pad, toY(v)); ctx.stroke();
    });

    // 十字准星
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.beginPath(); ctx.moveTo(pad, cy); ctx.lineTo(w - pad, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, pad); ctx.lineTo(cx, h - pad); ctx.stroke();
    ctx.restore();

    // 象限标签
    ctx.font = '600 12px sans-serif';
    ctx.fillStyle = 'rgba(248, 113, 113, 0.5)'; ctx.textAlign = 'right'; ctx.fillText('I. 主升黄金区 (放量+加速)', w - pad - 10, pad + 20);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.5)';  ctx.textAlign = 'left';  ctx.fillText('II. 黎明潜伏区 (缩量+修复)', pad + 10, pad + 20);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.42)'; ctx.textAlign = 'left';  ctx.fillText('III. 退潮回避区 (缩量+减速)', pad + 10, h - pad - 10);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.5)';  ctx.textAlign = 'right'; ctx.fillText('IV. 势能衰减区 (放量+减速)', w - pad - 10, h - pad - 10);

    // 轴说明
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right'; ctx.fillText('放量强度 X →', w - pad, cy - 8);
    ctx.textAlign = 'left';  ctx.fillText('↑ 增量势能 Y', cx + 8, pad + 12);

    const startDay = Math.max(0, currentDay - effTail + 1);

    sectors.forEach((sec, idx) => {
      const pts = sec.points;
      if (!pts || pts.length === 0) return;
      const isDimmed = hovered !== -1 && hovered !== idx;
      const isFocused = hovered === idx;
      const showTrail = !hidden[sec.sector_name] || isFocused;

      ctx.save();
      ctx.globalAlpha = isDimmed ? 0.14 : 1.0;

      // 1. 拖尾连线 + 历史节点
      if (showTrail) {
        for (let d = startDay; d < currentDay; d++) {
          const p0 = pts[d];
          const p1 = pts[d + 1];
          if (!p0 || !p1) continue;
          const ratio = (d - startDay + 1) / Math.max(1, currentDay - startDay);
          ctx.strokeStyle = sec.color;
          ctx.globalAlpha = (isDimmed ? 0.12 : 1) * (0.15 + 0.85 * ratio);
          ctx.lineWidth = 1.2 + 2.5 * ratio;
          ctx.beginPath();
          ctx.moveTo(toX(p0.x), toY(p0.y));
          ctx.lineTo(toX(p1.x), toY(p1.y));
          ctx.stroke();

          ctx.fillStyle = sec.color;
          ctx.beginPath();
          ctx.arc(toX(p0.x), toY(p0.y), 1.8 + 1.8 * ratio, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. 头部气泡（红涨绿跌外环 + 内芯 + 方向箭头）
      ctx.globalAlpha = isDimmed ? 0.18 : 1.0;
      const head = pts[currentDay];
      if (!head) { ctx.restore(); return; }
      const hx = toX(head.x);
      const hy = toY(head.y);
      // 气泡半径随成交占比（体量）缩放
      const base = Math.sqrt(Math.max(0.3, head.share ?? 0)) * 1.35 + 4;
      const r = showTrail ? base : 5;

      ctx.beginPath();
      ctx.arc(hx, hy, r + 2.5, 0, Math.PI * 2);
      ctx.fillStyle = (head.pct_change ?? 0) >= 0 ? UP : DOWN;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(hx, hy, r, 0, Math.PI * 2);
      ctx.fillStyle = sec.color;
      ctx.fill();

      // 方向箭头（相对上一日）
      if (currentDay > 0 && showTrail) {
        const prev = pts[currentDay - 1];
        if (prev) {
          const px = toX(prev.x);
          const py = toY(prev.y);
          const dx = hx - px;
          const dy = hy - py;
          if (Math.hypot(dx, dy) > 1.5) {
            const ang = Math.atan2(dy, dx);
            const ax = hx + Math.cos(ang) * (r + 10);
            const ay = hy + Math.sin(ang) * (r + 10);
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(ax - Math.cos(ang - 0.5) * 7, ay - Math.sin(ang - 0.5) * 7);
            ctx.lineTo(ax - Math.cos(ang + 0.5) * 7, ay - Math.sin(ang + 0.5) * 7);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      // 3. 标签 + 预警角标
      const st = getStatus(head, currentDay > 0 ? pts[currentDay - 1] : null);
      ctx.font = isFocused ? 'bold 13px sans-serif' : '600 12px sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      let label = sec.sector_name;
      if (st.text.includes('降速')) label += ' ↘降速';
      ctx.fillText(label, hx + r + 10, hy + 4);

      ctx.restore();
    });
  }, [sectors, dates, currentDay, effTail, hovered, hidden, range]);

  useEffect(() => { draw(); }, [draw]);
  useEffect(() => {
    const onResize = () => draw();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [draw]);

  // 画布悬停：命中最近板块头部 + 展示 tooltip
  const handleMouseMove = (e) => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const tip = tooltipRef.current;
    if (!wrap || !canvas || !tip) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    const pad = 46;
    const toX = (x) => pad + ((x + range) / (2 * range)) * (w - 2 * pad);
    const toY = (y) => h - pad - ((y + range) / (2 * range)) * (h - 2 * pad);

    let found = -1;
    let minDist = 32;
    sectors.forEach((sec, idx) => {
      const p = sec.points?.[currentDay];
      if (!p) return;
      const dist = Math.hypot(mx - toX(p.x), my - toY(p.y));
      if (dist < minDist) { minDist = dist; found = idx; }
    });

    if (found !== hovered) setHovered(found);

    if (found !== -1) {
      const sec = sectors[found];
      const p = sec.points[currentDay];
      const st = getStatus(p, currentDay > 0 ? sec.points[currentDay - 1] : null);
      tip.style.display = 'block';
      tip.style.left = Math.min(w - 200, mx + 16) + 'px';
      tip.style.top = Math.max(10, my - 20) + 'px';
      tip.innerHTML = `
        <div style="font-weight:bold;color:${sec.color};margin-bottom:4px;">${sec.sector_name} · ${st.text}</div>
        <div>成交占比：<b>${(p.share ?? 0).toFixed(2)}%</b></div>
        <div>今日涨跌：<b style="color:${pctColor(p.pct_change)}">${pctText(p.pct_change)}</b></div>
        <div>放量强度(X)：${(p.x ?? 0).toFixed(3)}</div>
        <div>增量势能(Y)：${(p.y ?? 0).toFixed(3)}</div>
      `;
    } else {
      tip.style.display = 'none';
    }
  };

  const handleMouseLeave = () => {
    setHovered(-1);
    if (tooltipRef.current) tooltipRef.current.style.display = 'none';
  };

  const toggleHidden = (name) => setHidden((h) => ({ ...h, [name]: !h[name] }));

  // 添加板块（去重，保留顺序）
  const addSectors = (names) => {
    setSelectedSectors((prev) => {
      const next = [...prev];
      (names || []).forEach((n) => {
        if (n && !next.includes(n)) next.push(n);
      });
      return next;
    });
  };
  const removeSector = (name) => setSelectedSectors((prev) => prev.filter((n) => n !== name));

  // 侧栏表格数据（当前日）
  const tableData = useMemo(
    () => sectors.map((s) => ({ ...s, pt: s.points?.[currentDay] })).filter((s) => s.pt),
    [sectors, currentDay],
  );

  const columns = [
    {
      title: '尾', key: 'trail', width: 40,
      render: (_, s) => (
        <input
          type="checkbox"
          checked={!hidden[s.sector_name]}
          onChange={() => toggleHidden(s.sector_name)}
          style={{ cursor: 'pointer' }}
        />
      ),
    },
    {
      title: '板块', key: 'name', dataIndex: 'sector_name',
      render: (name, s) => (
        <span>
          <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: s.color, marginRight: 6 }} />
          <b style={{ color: '#e2e8f0' }}>{name}</b>
        </span>
      ),
    },
    {
      title: '涨跌', key: 'pct', width: 84, align: 'right',
      render: (_, s) => <span style={{ color: pctColor(s.pt.pct_change), fontFamily: 'monospace' }}>{pctText(s.pt.pct_change)}</span>,
    },
    {
      title: '占比', key: 'share', width: 84, align: 'right',
      render: (_, s) => <span style={{ fontFamily: 'monospace', color: '#cbd5e1' }}>{(s.pt.share ?? 0).toFixed(1)}%</span>,
    },
    {
      title: '势能诊断', key: 'status', width: 110,
      render: (_, s) => {
        const st = getStatus(s.pt, currentDay > 0 ? s.points[currentDay - 1] : null);
        return <Tag color={st.cls === 'up' ? 'red' : st.cls === 'warn' ? 'orange' : st.cls === 'seed' ? 'green' : 'default'} style={{ margin: 0 }}>{st.text}</Tag>;
      },
    },
    {
      title: '', key: 'action', width: 64, align: 'right',
      render: (_, s) => (
        <Button type="text" size="small" danger disabled={isFetching} onClick={() => removeSector(s.sector_name)}>移除</Button>
      ),
    },
  ];

  const dayLabel = dates[currentDay] ? `${currentDay + 1} / ${nDays} · ${dates[currentDay]}` : '';

  return (
    <div style={{ padding: '20px 24px', background: '#0b0f17', minHeight: '100vh' }}>
      {/* 顶栏 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div>
          <Title level={2} style={{ color: '#f8fafc', margin: 0, fontSize: 20 }}>🔄 板块资金增量势能漂移雷达</Title>
          <Text type="secondary" style={{ fontSize: 12 }}>
            X轴: 成交额占比速度（放量/缩量） · Y轴: 增量势能（二阶加速度） · 轨迹顺时针轮动
          </Text>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <Select
            mode="multiple"
            showSearch
            optionFilterProp="label"
            placeholder="手动选择要展示的板块"
            value={[]}
            onChange={addSectors}
            disabled={isFetching}
            loading={!sectorOptions}
            style={{ minWidth: 340, maxWidth: 520 }}
            options={(sectorOptions || []).map((s) => ({ value: s.name, label: `${s.name} (${s.stock_count})` }))}
          />
          <DatePicker
            value={selectedDate}
            onChange={(d) => setSelectedDate(d || null)}
            allowClear={false}
            style={{ background: '#131a26', borderColor: '#1e293b', color: '#fff' }}
          />
        </div>
      </div>

      {selectedSectors.length === 0 ? (
        <Empty description="请先在上方选择要展示的板块（可搜索、可多选）" style={{ padding: 80 }} />
      ) : !effectiveData ? (
        <div style={{ textAlign: 'center', padding: 80 }}><Spin size="large" /></div>
      ) : (
        <div style={{ position: 'relative' }}>
          {nDays === 0 || sectors.length === 0 ? (
            <Empty description="暂无轮动数据" style={{ padding: 80 }} />
          ) : (
            <>
              {/* 雷达图 */}
          <div
            ref={wrapRef}
            style={{
              position: 'relative', background: '#131a26', border: '1px solid #1e293b',
              borderRadius: 10, height: 560, overflow: 'hidden',
            }}
          >
            <canvas
              ref={canvasRef}
              style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
            />
            <div ref={tooltipRef} style={{
              position: 'absolute', pointerEvents: 'none', display: 'none',
              background: 'rgba(15, 23, 42, 0.94)', border: '1px solid #334155',
              borderRadius: 8, padding: '10px 12px', fontSize: 12, lineHeight: 1.6,
              color: '#f1f5f9', boxShadow: '0 8px 24px rgba(0,0,0,0.5)', zIndex: 10, minWidth: 170,
            }} />
          </div>

          {/* 时间轴 */}
          <div style={{ background: '#131a26', border: '1px solid #1e293b', borderRadius: 10, padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 14, marginTop: 12 }}>
            <Button
              type={playing ? 'default' : 'primary'}
              danger={playing}
              onClick={() => {
                if (playing) { setPlaying(false); }
                else if (currentDay >= nDays - 1) { setCurrentDay(0); setPlaying(true); }
                else { setPlaying(true); }
              }}
            >
              {playing ? '⏸ 暂停' : '▶ 播放轮动'}
            </Button>
            <span style={{ color: '#64748b', whiteSpace: 'nowrap' }}>拖尾: <b style={{ color: '#e2e8f0' }}>{effTail}</b> 天</span>
            <div style={{ width: 120 }}>
              <Slider min={4} max={15} value={tailLen} onChange={setTailLen} style={{ margin: 0 }} />
            </div>
            <span style={{ color: '#64748b', whiteSpace: 'nowrap' }}>速度:</span>
            <Select
              size="small"
              value={speed}
              onChange={setSpeed}
              options={[0.5, 1, 1.5, 2].map((v) => ({ value: v, label: `${v}x` }))}
              style={{ width: 72 }}
            />
            <span style={{ color: '#64748b', whiteSpace: 'nowrap' }}>时间轴:</span>
            <div style={{ flex: 1 }}>
              <Slider min={0} max={Math.max(0, nDays - 1)} value={currentDay} onChange={setCurrentDay} style={{ margin: 0 }} />
            </div>
            <div style={{ fontFamily: 'monospace', fontSize: 13, color: '#38bdf8', minWidth: 150, textAlign: 'right' }}>{dayLabel}</div>
          </div>

          {/* 板块实时象限与状态 */}
          <div style={{ background: '#131a26', border: '1px solid #1e293b', borderRadius: 10, padding: 14, marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <Text strong style={{ color: '#cbd5e1', fontSize: 14 }}>板块实时象限与状态</Text>
              <Text type="secondary" style={{ fontSize: 11 }}>悬停高亮 / 勾选显隐拖尾 · 移除板块</Text>
            </div>
            <Table
              rowKey="sector_name"
              columns={columns}
              dataSource={tableData}
              size="small"
              pagination={false}
              onRow={(record, idx) => ({
                onMouseEnter: () => setHovered(idx),
                onMouseLeave: () => setHovered(-1),
                style: { cursor: 'pointer' },
              })}
            />
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #1e293b', fontSize: 11.5, color: '#94a3b8', lineHeight: 1.7 }}>
              <div><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', border: '2px solid #ef4444', marginRight: 4 }} />外圈红环 = 当日上涨 &nbsp; <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', border: '2px solid #22c55e', marginRight: 4 }} />外圈绿环 = 当日下跌</div>
              <div>• <b>气泡大小</b>代表板块成交占比（体量）</div>
              <div>• <b>↘ 降速预警</b>：仍在第一象限但加速度已拐头向下</div>
              <div>• 拖动上方时间轴或点“播放”回放资金轮动</div>
            </div>
              </div>
            </>
          )}
          {isFetching && (
            <div style={{ position: 'absolute', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(11, 15, 23, 0.55)', borderRadius: 10, backdropFilter: 'blur(2px)' }}>
              <Spin size="large" tip="板块更新中...">
                <div style={{ width: 140, height: 70 }} />
              </Spin>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
