import { useMemo, useState } from 'react'
import { useNotices } from '../components/Notices.jsx'
import { BarChart, Heatmap, LineChart } from '../components/Charts.jsx'
import { STORY_STATS, seedDailyStats } from '../lib/mockData.js'
import { DAY, FORMATS, buildHeatmap, engagementRate } from '../lib/rules.js'
import { fmtDate, fmtDateTime, fmtNum, fmtPct } from '../lib/format.js'

const sum = (rows, key) => rows.reduce((a, r) => a + r[key], 0)
const avg = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length

// Quote for CSV, and neutralize spreadsheet formula injection.
function csvCell(v) {
  let s = String(v ?? '')
  if (/^[=+\-@]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function Analytics({ posts, samples }) {
  const notices = useNotices()
  const [range, setRange] = useState(30)
  const daily = useMemo(() => seedDailyStats(Date.now()), [])
  const heat = useMemo(() => buildHeatmap(samples), [samples])

  const cur = daily.slice(-range)
  const prev = daily.slice(-2 * range, -range)
  const followers = cur.at(-1).followers
  const followerDelta = followers - prev.at(-1).followers
  const reach = sum(cur, 'reach')
  const reachChange = reach / sum(prev, 'reach') - 1
  const impressions = sum(cur, 'impressions')

  const since = Date.now() - range * DAY
  const published = posts.filter((p) => p.status === 'published' && p.metrics?.reach > 0)
  const inRange = published.filter((p) => p.publishedAt >= since)
  const er = inRange.length ? avg(inRange.map((p) => engagementRate(p.metrics))) : null
  const storyCompletion = STORY_STATS.reduce((a, s) => a + s.completed, 0) / STORY_STATS.reduce((a, s) => a + s.started, 0)

  const byFormat = ['reel', 'carousel', 'image']
    .map((t) => {
      const ps = published.filter((p) => p.type === t)
      return { label: FORMATS[t].label, value: ps.length ? avg(ps.map((p) => p.metrics.reach)) : 0, n: ps.length }
    })
    .filter((r) => r.n)
  const top = [...published].sort((a, b) => engagementRate(b.metrics) - engagementRate(a.metrics))

  function exportCsv() {
    try {
      const header = ['Post', 'Format', 'Published', 'Reach', 'Impressions', 'Likes', 'Comments', 'Saves', 'Shares', 'Engagement rate']
      const rows = top.map((p) => [
        p.asset.label,
        FORMATS[p.type].label,
        new Date(p.publishedAt).toISOString(),
        p.metrics.reach,
        p.metrics.impressions,
        p.metrics.likes,
        p.metrics.comments,
        p.metrics.saves,
        p.metrics.shares,
        engagementRate(p.metrics).toFixed(4),
      ])
      const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `gridline-posts-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      notices.toast('success', `Exported ${rows.length} posts to CSV.`)
    } catch (err) {
      notices.toast('error', `Export failed: ${err.message}`)
    }
  }

  return (
    <div className="analytics">
      <header className="page-head row">
        <div>
          <h1>Analytics</h1>
          <p className="muted">
            Organic only. Stored daily from the day the account connected ({fmtDate(daily[0].t)}), so history doesn’t age out.
          </p>
        </div>
        <div className="segmented" role="radiogroup" aria-label="Date range">
          {[30, 90].map((r) => (
            <button key={r} role="radio" aria-checked={range === r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>
              Last {r} days
            </button>
          ))}
        </div>
      </header>

      <div className="stats">
        <Stat label="Followers" value={fmtNum(followers)} delta={`${followerDelta >= 0 ? '+' : ''}${fmtNum(followerDelta)} vs ${range} days ago`} good={followerDelta >= 0} testId="stat-followers" />
        <Stat label="Reach" value={fmtNum(reach)} delta={`${reachChange >= 0 ? '+' : ''}${fmtPct(reachChange)} vs previous ${range} days`} good={reachChange >= 0} testId="stat-reach" />
        <Stat label="Impressions" value={fmtNum(impressions)} />
        <Stat label="Engagement rate" value={er == null ? '—' : fmtPct(er, 2)} note={`${inRange.length} posts in range`} />
        <Stat label="Story completion" value={fmtPct(storyCompletion)} note={`${STORY_STATS.length} recent Stories`} />
      </div>

      <div className="analytics-grid">
        <section className="card">
          <h2>Follower growth</h2>
          <LineChart points={cur.map((d) => ({ t: d.t, v: d.followers }))} format={fmtNum} label={`Followers over the last ${range} days`} testId="followers-chart" />
        </section>
        <section className="card">
          <h2>Average reach by format</h2>
          <BarChart rows={byFormat} format={fmtNum} describe={(r) => `${r.label}: ${fmtNum(r.value)} avg reach across ${r.n} posts`} testId="format-chart" />
        </section>
        <section className="card span-2">
          <h2>Best time to publish</h2>
          <p className="muted small">Average engagement rate by weekday and hour, from 90 days of posts. The Planner’s “Best time” option uses this.</p>
          <Heatmap heat={heat} testId="heatmap" />
        </section>
        <section className="card span-2">
          <div className="card-head">
            <h2>Top posts</h2>
            <button className="btn btn-sm" onClick={exportCsv} data-testid="export-csv">
              Export CSV
            </button>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Post</th>
                  <th>Format</th>
                  <th>Published</th>
                  <th className="num">Reach</th>
                  <th className="num">Saves</th>
                  <th className="num">Engagement rate</th>
                </tr>
              </thead>
              <tbody>
                {top.map((p) => (
                  <tr key={p.id}>
                    <td>{p.asset.label}</td>
                    <td>{FORMATS[p.type].label}</td>
                    <td>{fmtDateTime(p.publishedAt)}</td>
                    <td className="num">{fmtNum(p.metrics.reach)}</td>
                    <td className="num">{fmtNum(p.metrics.saves)}</td>
                    <td className="num">{fmtPct(engagementRate(p.metrics), 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}

function Stat({ label, value, delta, good, note, testId }) {
  return (
    <div className="card stat" data-testid={testId}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {delta && (
        <div className={`stat-delta ${good ? 'up' : 'down'}`}>
          <span aria-hidden>{good ? '▲' : '▼'}</span> {delta}
        </div>
      )}
      {note && <div className="muted small">{note}</div>}
    </div>
  )
}
