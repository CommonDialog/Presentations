import { useNotices } from '../components/Notices.jsx'
import { StatusChip } from '../components/Chips.jsx'
import { QUEUE_SLOTS } from '../lib/mockData.js'
import { FORMATS, openQueueSlots } from '../lib/rules.js'
import { artStyle, fmtDateTime, fmtDay, fmtTime } from '../lib/format.js'

const DAYS_AHEAD = 14

function sameDay(a, b) {
  const x = new Date(a)
  const y = new Date(b)
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate()
}

export function Queue({ posts, dispatch, role, onPublish }) {
  const notices = useNotices()
  const now = Date.now()
  const isApprover = role === 'approver'

  const attention = posts.filter((p) => p.status === 'pending' || p.status === 'failed').sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0))
  const upcoming = posts.filter((p) => p.scheduledAt != null && (p.status === 'scheduled' || p.status === 'publishing'))
  const drafts = posts.filter((p) => p.status === 'draft')
  const recent = posts.filter((p) => p.status === 'published').sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 5)
  const open = openQueueSlots(QUEUE_SLOTS, posts, now, DAYS_AHEAD)

  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() + i)
    return d.getTime()
  })

  function approve(p) {
    if (!isApprover) return
    if (p.scheduledAt <= Date.now()) {
      notices.toast('error', `"${p.asset.label}" has a publish time in the past. Reschedule it before approving.`)
      return
    }
    dispatch({ type: 'update', id: p.id, patch: { status: 'scheduled', approvedBy: 'You' } })
    notices.toast('success', `Approved "${p.asset.label}" for ${fmtDateTime(p.scheduledAt)}.`)
  }

  function reject(p) {
    if (!isApprover) return
    dispatch({ type: 'update', id: p.id, patch: { status: 'draft', note: 'Sent back by approver for changes.' } })
    notices.toast('info', `Sent "${p.asset.label}" back to drafts.`)
  }

  function removeSticker(p) {
    dispatch({ type: 'update', id: p.id, patch: { stickers: [], status: 'scheduled', error: null, note: `${p.note ?? 'Story'} (sticker removed)` } })
    notices.toast('info', 'Sticker removed. Add it in the Instagram app after publishing if you need it.')
  }

  const actions = (p) => (
    <div className="row-actions">
      {p.status === 'pending' && (
        <>
          <button className="btn btn-sm btn-primary" disabled={!isApprover} onClick={() => approve(p)}>
            Approve
          </button>
          <button className="btn btn-sm" disabled={!isApprover} onClick={() => reject(p)}>
            Send back
          </button>
          {!isApprover && <small className="muted">Approver only</small>}
        </>
      )}
      {p.status === 'scheduled' && (
        <button className="btn btn-sm" onClick={() => onPublish(p)}>
          Publish now
        </button>
      )}
      {p.status === 'failed' && (
        <>
          {p.stickers?.length > 0 && (
            <button className="btn btn-sm btn-primary" onClick={() => removeSticker(p)}>
              Remove sticker
            </button>
          )}
          <button className="btn btn-sm" onClick={() => onPublish(p)}>
            Retry
          </button>
        </>
      )}
    </div>
  )

  return (
    <div>
      <header className="page-head">
        <h1>Queue</h1>
        <p className="muted">Recurring slots, approvals and everything about to go out.</p>
      </header>

      <div className="queue-cols">
        <div>
          <section className="card">
            <h2>Needs attention {attention.length > 0 && <span className="count">{attention.length}</span>}</h2>
            {attention.length === 0 ? (
              <p className="empty-note">Nothing waiting on you.</p>
            ) : (
              <ul className="q-list">
                {attention.map((p) => (
                  <Row key={p.id} post={p} actions={actions(p)} showDate />
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2>Next {DAYS_AHEAD} days</h2>
            {days.map((day) => {
              const entries = [
                ...upcoming.filter((p) => sameDay(p.scheduledAt, day)),
                ...open.filter((t) => sameDay(t, day)).map((t) => ({ id: `slot-${t}`, openSlot: true, scheduledAt: t })),
              ].sort((a, b) => a.scheduledAt - b.scheduledAt)
              if (!entries.length) return null
              return (
                <div key={day} className="q-day">
                  <h3>{fmtDay(day)}</h3>
                  <ul className="q-list">
                    {entries.map((e) =>
                      e.openSlot ? (
                        <li key={e.id} className="q-row open-slot">
                          <time>{fmtTime(e.scheduledAt)}</time>
                          <span className="muted">Open queue slot</span>
                        </li>
                      ) : (
                        <Row key={e.id} post={e} actions={actions(e)} />
                      ),
                    )}
                  </ul>
                </div>
              )
            })}
          </section>
        </div>

        <div>
          <section className="card">
            <h2>Drafts</h2>
            {drafts.length === 0 ? (
              <p className="empty-note">No drafts.</p>
            ) : (
              <ul className="q-list">
                {drafts.map((p) => (
                  <Row key={p.id} post={p} />
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <h2>Recently published</h2>
            <ul className="q-list">
              {recent.map((p) => (
                <Row key={p.id} post={p} showDate />
              ))}
            </ul>
          </section>
          <section className="card">
            <h2>Queue slots</h2>
            <ul className="slot-list">
              {QUEUE_SLOTS.map((s) => {
                const d = new Date(2026, 0, 4 + s.day, s.hour, s.minute) // Jan 4 2026 is a Sunday
                return <li key={`${s.day}-${s.hour}-${s.minute}`}>{d.toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}</li>
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}

function Row({ post, actions, showDate = false }) {
  const when = post.status === 'published' ? post.publishedAt : post.scheduledAt
  return (
    <li className="q-row" data-testid={`q-${post.id}`}>
      <time>{when ? (showDate ? fmtDateTime(when) : fmtTime(when)) : '—'}</time>
      <span className="thumb" style={artStyle(post.asset)} />
      <div className="q-main">
        <div className="q-title">
          {post.asset.label} <span className="fmt">{FORMATS[post.type].label}</span>
          {post.submittedBy && <span className="muted small"> · by {post.submittedBy}</span>}
        </div>
        <div className="q-caption">{post.caption || post.note || <span className="muted">No caption</span>}</div>
        {post.error && (
          <div className="q-error" role="alert">
            ⚠ {post.error}
          </div>
        )}
      </div>
      <StatusChip status={post.status} />
      {actions}
    </li>
  )
}
