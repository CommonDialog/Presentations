import { useState } from 'react'
import { rankSlots } from '../lib/rules.js'
import { DAY_NAMES, fmtDate, fmtPct, hourLabel } from '../lib/format.js'

// Sequential blue ramp (steps 100..700), light -> dark = low -> high.
const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e']

function niceTicks(min, max, count) {
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / mag
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag
  const out = []
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(+v.toFixed(10))
  return out
}

export function LineChart({ points, format, label, testId }) {
  const [hover, setHover] = useState(null)
  const W = 640
  const H = 220
  const P = { l: 56, r: 16, t: 12, b: 28 }
  const vs = points.map((p) => p.v)
  const pad = (Math.max(...vs) - Math.min(...vs)) * 0.1 || 1
  const min = Math.min(...vs) - pad
  const max = Math.max(...vs) + pad
  const x = (i) => P.l + (i / (points.length - 1)) * (W - P.l - P.r)
  const y = (v) => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('')
  const xTicks = [0, Math.floor((points.length - 1) / 2), points.length - 1]

  function onMove(e) {
    const r = e.currentTarget.getBoundingClientRect()
    const vx = ((e.clientX - r.left) / r.width) * W
    const i = Math.round(((vx - P.l) / (W - P.l - P.r)) * (points.length - 1))
    setHover(Math.max(0, Math.min(points.length - 1, i)))
  }

  return (
    <div className="chart" data-testid={testId}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {niceTicks(min, max, 4).map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="gridline" />
            <text x={P.l - 8} y={y(t)} className="tick" textAnchor="end" dominantBaseline="middle">
              {format(t)}
            </text>
          </g>
        ))}
        <line x1={P.l} x2={W - P.r} y1={H - P.b} y2={H - P.b} className="baseline" />
        {xTicks.map((i) => (
          <text key={i} x={x(i)} y={H - 8} className="tick" textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>
            {fmtDate(points[i].t)}
          </text>
        ))}
        <path d={d} className="series-line" />
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} className="crosshair" />
            <circle cx={x(hover)} cy={y(points[hover].v)} r={4} className="series-dot" />
          </g>
        )}
        <rect x={P.l} y={P.t} width={W - P.l - P.r} height={H - P.t - P.b} fill="transparent" />
      </svg>
      {hover != null && (
        <div className="tooltip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(points[hover].v) / H) * 100}%` }} data-testid="tooltip">
          <b>{format(points[hover].v)}</b>
          <span>{fmtDate(points[hover].t)}</span>
        </div>
      )}
    </div>
  )
}

export function Heatmap({ heat, testId }) {
  const [hover, setHover] = useState(null)
  const [table, setTable] = useState(false)
  const vals = heat.cells.filter((c) => c.avg != null).map((c) => c.avg)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const color = (v) => (v == null ? 'var(--empty-cell)' : RAMP[Math.min(RAMP.length - 1, Math.floor(((v - min) / (max - min || 1)) * RAMP.length))])
  const top = rankSlots(heat).slice(0, 3)
  const cell = (day, hour) => heat.cells.find((c) => c.day === day && c.hour === hour)

  return (
    <div data-testid={testId}>
      <div className="chart-toolbar">
        <span className="small">
          Best slots:{' '}
          {top.map((c, i) => (
            <b key={i}>
              {i > 0 && ', '}
              {DAY_NAMES[c.day]} {hourLabel(c.hour)} ({fmtPct(c.avg)})
            </b>
          ))}
        </span>
        <button className="link-btn" onClick={() => setTable((t) => !t)} data-testid="heatmap-toggle">
          {table ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {table ? (
        <div className="table-scroll">
          <table className="data-table" data-testid="heatmap-table">
            <thead>
              <tr>
                <th />
                {heat.hours.map((h) => (
                  <th key={h}>{hourLabel(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAY_NAMES.map((name, day) => (
                <tr key={day}>
                  <th>{name}</th>
                  {heat.hours.map((h) => {
                    const c = cell(day, h)
                    return <td key={h}>{c.avg == null ? '—' : fmtPct(c.avg)}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="heatmap" style={{ gridTemplateColumns: `40px repeat(${heat.hours.length}, 1fr)` }} role="img" aria-label="Average engagement rate by weekday and hour">
            <span />
            {heat.hours.map((h) => (
              <span key={h} className="hm-hour">
                {h % 3 === 0 ? hourLabel(h) : ''}
              </span>
            ))}
            {DAY_NAMES.map((name, day) => [
              <span key={`l${day}`} className="hm-day">
                {name}
              </span>,
              ...heat.hours.map((h) => {
                const c = cell(day, h)
                const on = hover && hover.day === day && hover.hour === h
                return (
                  <div
                    key={`${day}-${h}`}
                    className={`hm-cell ${on ? 'on' : ''}`}
                    style={{ background: color(c.avg) }}
                    onMouseEnter={() => setHover(c)}
                    onMouseLeave={() => setHover(null)}
                    data-testid={`hm-${day}-${h}`}
                  >
                    {on && (
                      <div className="tooltip hm-tip" data-testid="tooltip">
                        <b>{c.avg == null ? 'No data' : fmtPct(c.avg)}</b>
                        <span>
                          {DAY_NAMES[day]} {hourLabel(h)} · {c.count} posts
                        </span>
                      </div>
                    )}
                  </div>
                )
              }),
            ])}
          </div>
          <div className="ramp-legend">
            <span className="muted small">Lower</span>
            {RAMP.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
            <span className="muted small">Higher avg engagement rate</span>
          </div>
        </>
      )}
    </div>
  )
}

export function BarChart({ rows, format, describe, testId }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(...rows.map((r) => r.value))
  return (
    <div className="bars" data-testid={testId}>
      {rows.map((r) => (
        <div key={r.label} className="bar-row" onMouseEnter={() => setHover(r.label)} onMouseLeave={() => setHover(null)}>
          <span className="bar-label">{r.label}</span>
          <div className="bar-track">
            <div className="bar" style={{ width: `${(r.value / max) * 100}%` }} />
            <span className="bar-value">{format(r.value)}</span>
            {hover === r.label && (
              <div className="tooltip bar-tip" style={{ left: `${(r.value / max) * 100}%` }}>
                {describe(r)}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
