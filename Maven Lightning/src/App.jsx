import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { NoticesProvider, StripArea, useNotices } from './components/Notices.jsx'
import { ErrorBoundary } from './components/ErrorBoundary.jsx'
import { postsReducer } from './lib/posts.js'
import { ACCOUNT, seedEngagementSamples, seedPosts } from './lib/mockData.js'
import { createMockInstagram } from './lib/mockInstagram.js'
import { log } from './lib/log.js'
import { Planner } from './views/Planner.jsx'
import { Queue } from './views/Queue.jsx'
import { Inbox } from './views/Inbox.jsx'
import { Automations } from './views/Automations.jsx'
import { Analytics } from './views/Analytics.jsx'

const VIEWS = [
  ['planner', 'Planner', '▦'],
  ['queue', 'Queue', '◷'],
  ['inbox', 'Inbox', '✉'],
  ['automations', 'Automations', '⚡'],
  ['analytics', 'Analytics', '📈'],
]

export default function App() {
  return (
    <NoticesProvider>
      <Shell />
    </NoticesProvider>
  )
}

function Shell() {
  const notices = useNotices()
  const [view, setView] = useState('planner')
  const [role, setRole] = useState('editor')
  const [posts, dispatch] = useReducer(postsReducer, undefined, () => seedPosts(Date.now()))
  const samples = useMemo(() => seedEngagementSamples(), [])
  const ig = useMemo(() => createMockInstagram(), [])
  const postsRef = useRef(posts)
  postsRef.current = posts

  useEffect(() => {
    notices.showStrip({
      id: 'token',
      kind: 'warning',
      text: `Access token for @${ACCOUNT.handle} expires in 5 days. Reconnect to keep publishing.`,
      action: {
        label: 'Reconnect',
        onClick: () => {
          notices.dismissStrip('token')
          notices.toast('success', `Reconnected @${ACCOUNT.handle} (mock). Token renewed for 60 days.`)
        },
      },
    })
  }, [notices])

  const publish = useCallback(
    async (post) => {
      dispatch({ type: 'update', id: post.id, patch: { status: 'publishing', error: null } })
      try {
        const res = await ig.publish(post)
        dispatch({
          type: 'update',
          id: post.id,
          patch: { status: 'published', publishedAt: res.publishedAt, mediaId: res.mediaId, metrics: { reach: 0, impressions: 0, likes: 0, comments: 0, saves: 0, shares: 0 } },
        })
        notices.toast('success', `Published "${post.asset.label}".`)
      } catch (err) {
        log.error('publish', `failed ${post.id}`, err)
        dispatch({ type: 'update', id: post.id, patch: { status: 'failed', error: err.message } })
        notices.toast('error', `Couldn't publish "${post.asset.label}": ${err.message}`)
      }
    },
    [ig, notices],
  )

  // The scheduler: publish anything that's due.
  useEffect(() => {
    const tick = () => {
      for (const p of postsRef.current) {
        if (p.status === 'scheduled' && p.scheduledAt <= Date.now()) publish(p)
      }
    }
    const id = setInterval(tick, 10_000)
    return () => clearInterval(id)
  }, [publish])

  const counts = {
    queue: posts.filter((p) => p.status === 'pending' || p.status === 'failed').length,
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>▦</span> Gridline
        </div>
        <nav aria-label="Sections">
          {VIEWS.map(([id, label, icon]) => (
            <button key={id} className={`nav-item ${view === id ? 'on' : ''}`} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}>
              <span aria-hidden className="nav-icon">{icon}</span>
              {label}
              {counts[id] > 0 && <span className="badge" data-testid={`badge-${id}`}>{counts[id]}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <label className="field compact">
            <span className="label">Acting as</span>
            <select value={role} onChange={(e) => setRole(e.target.value)} data-testid="role">
              <option value="editor">Editor (drafts, submits)</option>
              <option value="approver">Approver (approves, schedules)</option>
            </select>
          </label>
          <div className="account">
            <span className="avatar" />
            <div>
              <b>@{ACCOUNT.handle}</b>
              <div className="muted">Business account · sample data</div>
            </div>
          </div>
        </div>
      </aside>
      <main className="main">
        <StripArea />
        <ErrorBoundary key={view}>
          {view === 'planner' && <Planner posts={posts} dispatch={dispatch} role={role} samples={samples} />}
          {view === 'queue' && <Queue posts={posts} dispatch={dispatch} role={role} onPublish={publish} />}
          {view === 'inbox' && <Inbox />}
          {view === 'automations' && <Automations />}
          {view === 'analytics' && <Analytics posts={posts} samples={samples} />}
        </ErrorBoundary>
      </main>
    </div>
  )
}
