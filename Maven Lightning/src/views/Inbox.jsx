import { useState } from 'react'
import { useNotices } from '../components/Notices.jsx'
import { SentimentChip } from '../components/Chips.jsx'
import { TEAM, seedThreads } from '../lib/mockData.js'
import { LIMITS, classifySentiment, formatDuration, messagingWindow, privateReplyStatus } from '../lib/rules.js'
import { fmtAgo } from '../lib/format.js'

const KINDS = { comment: 'Comment', ad_comment: 'Ad comment', dm: 'DM', story_reply: 'Story reply', mention: 'Story mention' }
const COMMENT_KINDS = new Set(['comment', 'ad_comment'])
const lastUser = (t) => [...t.messages].reverse().find((m) => m.from === 'user')

export function Inbox() {
  const notices = useNotices()
  const [threads, setThreads] = useState(() => seedThreads(Date.now()))
  const [selectedId, setSelectedId] = useState(null)
  const [kind, setKind] = useState('all')
  const [sentiment, setSentiment] = useState('all')
  const [text, setText] = useState('')
  const [replyMode, setReplyMode] = useState('public')
  const [humanTag, setHumanTag] = useState(false)
  const [sentThisHour, setSentThisHour] = useState(0)

  const now = Date.now()
  const enriched = threads.map((t) => ({ ...t, sentiment: classifySentiment(lastUser(t)?.text ?? '') }))
  const visible = enriched
    .filter((t) => (kind === 'all' || t.kind === kind) && (sentiment === 'all' || t.sentiment === sentiment))
    .sort((a, b) => b.lastUserAt - a.lastUserAt)
  const current = visible.find((t) => t.id === selectedId) ?? visible[0] ?? null
  const isComment = current && COMMENT_KINDS.has(current.kind)

  let gate = null
  if (current) {
    if (isComment && replyMode === 'public') {
      gate = { allowed: true, status: 'Public reply. Posts under the comment for everyone to see.' }
    } else if (isComment) {
      const s = privateReplyStatus({ commentAt: current.messages[0].at, alreadyReplied: current.privateReplied }, now, sentThisHour)
      gate = s.allowed
        ? { allowed: true, status: `Private reply allowed · ${formatDuration(s.msLeft)} left in the 7-day window · ${sentThisHour} / ${LIMITS.privateRepliesPerHour} sent this hour` }
        : { allowed: false, status: s.reason }
    } else {
      const w = messagingWindow(current.lastUserAt, now)
      if (w.state === 'open') gate = { allowed: true, status: `Messaging window open · ${formatDuration(w.msLeft)} left` }
      else if (w.state === 'human_agent')
        gate = {
          allowed: humanTag,
          needsTag: true,
          status: `24-hour window closed. A person can still reply with the Human Agent tag for ${formatDuration(w.msLeft)}. Automations can’t.`,
        }
      else gate = { allowed: false, status: 'Window closed. Instagram allows no reply until this person messages again.' }
    }
  }

  function select(id) {
    setSelectedId(id)
    setText('')
    setReplyMode('public')
    setHumanTag(false)
  }

  function send() {
    if (!current || !gate?.allowed || !text.trim()) return
    const isPrivate = isComment && replyMode === 'private'
    const via = isComment ? (isPrivate ? 'Private reply (DM)' : 'Public reply') : gate.needsTag ? 'DM · Human Agent tag' : 'DM'
    const msg = { from: 'brand', author: 'You', text: text.trim(), at: Date.now(), via }
    setThreads((ts) => ts.map((t) => (t.id === current.id ? { ...t, messages: [...t.messages, msg], privateReplied: t.privateReplied || isPrivate } : t)))
    if (isPrivate) setSentThisHour((n) => n + 1)
    setText('')
    setHumanTag(false)
    notices.toast('success', `${via} sent to @${current.handle} (mock).`)
  }

  function assign(assignee) {
    setThreads((ts) => ts.map((t) => (t.id === current.id ? { ...t, assignee: assignee || null, routedBy: null } : t)))
    notices.toast('info', assignee ? `Assigned to ${assignee}.` : 'Unassigned.')
  }

  return (
    <div>
      <header className="page-head">
        <h1>Inbox</h1>
        <p className="muted">Comments, ad comments, mentions, Story replies and DMs in one stream.</p>
      </header>

      <div className="filters" role="toolbar" aria-label="Filters">
        {['all', ...Object.keys(KINDS)].map((k) => (
          <button key={k} className={`pill ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>
            {k === 'all' ? 'All' : KINDS[k]}
          </button>
        ))}
        <span className="spacer" />
        <label className="inline">
          Sentiment
          <select value={sentiment} onChange={(e) => setSentiment(e.target.value)} data-testid="sentiment-filter">
            <option value="all">All</option>
            <option value="positive">Positive</option>
            <option value="neutral">Neutral</option>
            <option value="negative">Negative</option>
          </select>
        </label>
      </div>

      <div className="inbox">
        <ul className="thread-list card" aria-label="Conversations">
          {visible.length === 0 && <li className="empty-note">No conversations match these filters.</li>}
          {visible.map((t) => (
            <li key={t.id}>
              <button className={`thread-item ${current?.id === t.id ? 'on' : ''}`} onClick={() => select(t.id)} data-testid={`thread-${t.id}`}>
                <span className="avatar sm" />
                <span className="thread-body">
                  <span className="thread-top">
                    <b>@{t.handle}</b>
                    <span className="muted small">{fmtAgo(t.lastUserAt, now)}</span>
                  </span>
                  <span className="thread-snippet">{lastUser(t).text}</span>
                  <span className="thread-meta">
                    <span className="tag">{KINDS[t.kind]}</span>
                    <SentimentChip sentiment={t.sentiment} />
                    {t.assignee && <span className="muted small">→ {t.assignee}</span>}
                    {t.viewer && (
                      <span className="viewing" title={`${t.viewer} is viewing`}>
                        👀 {t.viewer}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>

        {current ? (
          <section className="card thread" aria-label="Conversation" data-testid="thread-detail">
            <div className="thread-head">
              <div>
                <h2>@{current.handle}</h2>
                <div className="muted small">
                  {KINDS[current.kind]}
                  {current.context ? ` · ${current.context}` : ''}
                </div>
              </div>
              <label className="inline">
                Assigned to
                <select value={current.assignee ?? ''} onChange={(e) => assign(e.target.value)} data-testid="assignee">
                  <option value="">Unassigned</option>
                  {TEAM.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
            </div>
            {current.routedBy && <div className="routing muted small">Auto-routed by rule: {current.routedBy}</div>}
            {current.viewer && (
              <div className="collision" role="status" data-testid="collision">
                👀 <b>{current.viewer}</b> is viewing this conversation right now. Check with them before you reply so the customer doesn’t get two answers.
              </div>
            )}

            <ol className="messages">
              {current.messages.map((m, i) => (
                <li key={i} className={`msg ${m.from}`}>
                  <div className="bubble">{m.text}</div>
                  <div className="muted small">
                    {m.from === 'brand' ? `${m.author} · ${m.via} · ` : ''}
                    {fmtAgo(m.at, now)}
                  </div>
                </li>
              ))}
            </ol>

            <div className="reply">
              {isComment && (
                <div className="segmented small" role="radiogroup" aria-label="Reply type">
                  <button role="radio" aria-checked={replyMode === 'public'} className={replyMode === 'public' ? 'on' : ''} onClick={() => setReplyMode('public')}>
                    Public reply
                  </button>
                  <button role="radio" aria-checked={replyMode === 'private'} className={replyMode === 'private' ? 'on' : ''} onClick={() => setReplyMode('private')}>
                    Private reply (DM)
                  </button>
                </div>
              )}
              <div className={`gate ${gate.needsTag ? 'warn' : gate.allowed ? 'ok' : 'blocked'}`} data-testid="gate">
                {gate.status}
              </div>
              {gate.needsTag && (
                <label className="checkbox">
                  <input type="checkbox" checked={humanTag} onChange={(e) => setHumanTag(e.target.checked)} data-testid="human-tag" />
                  I’m a person replying by hand. Send with the Human Agent tag.
                </label>
              )}
              <div className="reply-row">
                <textarea
                  rows={2}
                  value={text}
                  disabled={!gate.allowed && !gate.needsTag}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={gate.allowed || gate.needsTag ? 'Write a reply…' : 'Replies are blocked for this conversation'}
                  data-testid="reply-text"
                />
                <button className="btn btn-primary" disabled={!gate.allowed || !text.trim()} onClick={send} data-testid="send">
                  Send
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section className="card thread empty-note">Select a conversation.</section>
        )}
      </div>
    </div>
  )
}
