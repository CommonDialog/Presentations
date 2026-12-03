import { useMemo, useState } from 'react'
import { useNotices } from '../components/Notices.jsx'
import { PhonePreview } from '../components/PhonePreview.jsx'
import { ACCOUNT, ASSETS, QUEUE_SLOTS } from '../lib/mockData.js'
import { FORMATS, LIMITS, buildHeatmap, countHashtags, nextOpenQueueSlot, pickBestTime, swapSchedule, validatePost } from '../lib/rules.js'
import { artStyle, fmtCompact, fmtDateTime, fmtPct, fmtShort } from '../lib/format.js'

const UPCOMING = new Set(['scheduled', 'pending', 'failed', 'publishing'])
const emptyDraft = () => ({ type: 'image', asset: null, caption: '', firstComment: '' })

export function Planner({ posts, dispatch, role, samples }) {
  const notices = useNotices()
  const [draft, setDraft] = useState(emptyDraft)
  const [mode, setMode] = useState('queue')
  const [custom, setCustom] = useState('')
  const [errors, setErrors] = useState([])
  const [previewId, setPreviewId] = useState(null)
  const [dragOverId, setDragOverId] = useState(null)

  const now = Date.now()
  const heat = useMemo(() => buildHeatmap(samples), [samples])
  const queueAt = nextOpenQueueSlot(QUEUE_SLOTS, posts, now)
  const best = pickBestTime(heat, posts, now)
  const scheduledAt = mode === 'queue' ? queueAt : mode === 'best' ? (best?.at ?? null) : custom ? new Date(custom).getTime() : null

  const isStory = draft.type === 'story'
  const update = (patch) => {
    setDraft((d) => ({ ...d, ...patch }))
    setErrors([])
  }

  const draftPost = { ...draft, id: '__draft', status: 'draft', scheduledAt, caption: isStory ? '' : draft.caption, firstComment: isStory ? '' : draft.firstComment }
  const previewPost = (previewId && posts.find((p) => p.id === previewId)) || draftPost

  const feedUpcoming = posts.filter((p) => FORMATS[p.type].feed && p.scheduledAt != null && UPCOMING.has(p.status))
  const ghost = draft.asset && FORMATS[draft.type].feed && scheduledAt ? [{ ...draftPost, ghost: true }] : []
  const upcoming = [...feedUpcoming, ...ghost].sort((a, b) => b.scheduledAt - a.scheduledAt)
  const published = posts.filter((p) => FORMATS[p.type].feed && p.status === 'published').sort((a, b) => b.publishedAt - a.publishedAt)
  const stories = posts.filter((p) => p.type === 'story' && UPCOMING.has(p.status)).sort((a, b) => a.scheduledAt - b.scheduledAt)

  function onDrop(targetId, e) {
    e.preventDefault()
    setDragOverId(null)
    const sourceId = e.dataTransfer.getData('text/plain')
    if (!sourceId || sourceId === targetId) return
    try {
      swapSchedule(posts, sourceId, targetId) // dry run: throws with a readable reason
      dispatch({ type: 'swap', a: sourceId, b: targetId })
      notices.toast('success', 'Swapped publish times.')
    } catch (err) {
      notices.toast('error', err.message)
    }
  }

  function submit(kind) {
    const post = {
      id: crypto.randomUUID(),
      type: draft.type,
      asset: draft.asset,
      caption: isStory ? '' : draft.caption.trim(),
      firstComment: isStory ? '' : draft.firstComment.trim(),
      stickers: [],
      status: kind === 'draft' ? 'draft' : kind === 'approval' ? 'pending' : 'scheduled',
      scheduledAt: kind === 'draft' ? null : scheduledAt,
      submittedBy: 'You',
    }
    const errs = validatePost(post, { now: Date.now(), checkTime: kind !== 'draft' })
    if (errs.length) {
      setErrors(errs)
      return
    }
    dispatch({ type: 'add', post })
    notices.toast(
      'success',
      kind === 'draft' ? 'Saved to drafts.' : kind === 'approval' ? `Sent for approval · ${fmtDateTime(post.scheduledAt)}` : `Scheduled · ${fmtDateTime(post.scheduledAt)}`,
    )
    setDraft(emptyDraft())
    setCustom('')
    setMode('queue')
    setPreviewId(null)
  }

  const captionLen = draft.caption.length
  const tagCount = countHashtags(draft.caption)

  return (
    <div className="planner">
      <header className="page-head">
        <h1>Planner</h1>
        <p className="muted">Compose, preview on a phone, and arrange the grid before anything goes live.</p>
      </header>

      <div className="planner-cols">
        <section className="card composer" aria-label="Composer">
          <h2>New post</h2>

          <div className="field">
            <span className="label">Format</span>
            <div className="segmented" role="radiogroup" aria-label="Format">
              {Object.entries(FORMATS).map(([k, f]) => (
                <button key={k} type="button" role="radio" aria-checked={draft.type === k} className={draft.type === k ? 'on' : ''} onClick={() => update({ type: k })}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="label">
              Media <small>asset library</small>
            </span>
            <div className="assets">
              {ASSETS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`asset ${draft.asset?.id === a.id ? 'on' : ''}`}
                  style={artStyle(a)}
                  aria-pressed={draft.asset?.id === a.id}
                  onClick={() => {
                    update({ asset: a })
                    setPreviewId(null)
                  }}
                >
                  <span>{a.label}</span>
                </button>
              ))}
            </div>
          </div>

          {isStory ? (
            <p className="hint">Stories publish without a caption. Link and poll stickers can’t be added through the API, so add those in the Instagram app.</p>
          ) : (
            <>
              <label className="field">
                <span className="label">
                  Caption{' '}
                  <small className={captionLen > LIMITS.captionMaxChars || tagCount > LIMITS.hashtagsMax ? 'over' : ''} data-testid="caption-count">
                    {captionLen} / {LIMITS.captionMaxChars} · {tagCount} / {LIMITS.hashtagsMax} hashtags
                  </small>
                </span>
                <textarea rows={5} value={draft.caption} onChange={(e) => update({ caption: e.target.value })} data-testid="caption" placeholder="Write a caption…" />
              </label>
              <label className="field">
                <span className="label">
                  First comment <small>posts right after the media</small>
                </span>
                <input value={draft.firstComment} onChange={(e) => update({ firstComment: e.target.value })} placeholder="#hashtags or a link" data-testid="first-comment" />
              </label>
            </>
          )}

          <fieldset className="field when">
            <legend className="label">When</legend>
            <label className="radio">
              <input type="radio" name="when" checked={mode === 'queue'} onChange={() => setMode('queue')} />
              <span>
                <b>Next queue slot</b>
                <small data-testid="queue-time">{queueAt ? fmtDateTime(queueAt) : 'No open slot in the next 4 weeks'}</small>
              </span>
            </label>
            <label className="radio">
              <input type="radio" name="when" checked={mode === 'best'} onChange={() => setMode('best')} data-testid="mode-best" />
              <span>
                <b>Best time</b>
                <small data-testid="best-time">
                  {best ? `${fmtDateTime(best.at)} · ${fmtPct(best.cell.avg)} avg engagement at this hour` : 'Not enough history yet'}
                </small>
              </span>
            </label>
            <label className="radio">
              <input type="radio" name="when" checked={mode === 'custom'} onChange={() => setMode('custom')} data-testid="mode-custom" />
              <span>
                <b>Pick a time</b>
                {mode === 'custom' && (
                  <input
                    type="datetime-local"
                    value={custom}
                    onChange={(e) => {
                      setCustom(e.target.value)
                      setErrors([])
                    }}
                    data-testid="custom-time"
                  />
                )}
              </span>
            </label>
          </fieldset>

          {errors.length > 0 && (
            <div className="form-errors" role="alert" data-testid="form-errors">
              <strong>Can’t save this post yet</strong>
              <ul>
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="actions">
            {role === 'approver' ? (
              <button className="btn btn-primary" onClick={() => submit('schedule')} data-testid="submit">
                Schedule
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => submit('approval')} data-testid="submit">
                Submit for approval
              </button>
            )}
            <button className="btn" onClick={() => submit('draft')}>
              Save draft
            </button>
          </div>
        </section>

        <section className="phone-col" aria-label="Grid planner">
          <h2 className="col-title">
            Grid <small>drag upcoming posts to swap their times</small>
          </h2>
          <div className="phone">
            <div className="phone-screen">
              <div className="profile">
                <span className="avatar lg" />
                <div>
                  <b>{ACCOUNT.handle}</b>
                  <div className="muted small">{ACCOUNT.bio}</div>
                </div>
              </div>
              {stories.length > 0 && (
                <div className="story-row">
                  {stories.map((s) => (
                    <button key={s.id} className="story-dot" onClick={() => setPreviewId(s.id)} data-testid={`story-${s.id}`}>
                      <span className="ring" style={artStyle(s.asset)} />
                      <small>{fmtShort(s.scheduledAt)}</small>
                    </button>
                  ))}
                </div>
              )}
              <div className="ig-grid" data-testid="grid">
                {upcoming.map((p) => (
                  <Tile
                    key={p.id}
                    post={p}
                    upcoming
                    selected={previewPost.id === p.id}
                    dragOver={dragOverId === p.id}
                    onSelect={() => setPreviewId(p.ghost ? null : p.id)}
                    onDragOverId={setDragOverId}
                    onDrop={onDrop}
                  />
                ))}
                {published.map((p) => (
                  <Tile key={p.id} post={p} selected={previewPost.id === p.id} onSelect={() => setPreviewId(p.id)} />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="phone-col" aria-label="Post preview">
          <h2 className="col-title">
            Preview{' '}
            {previewId ? (
              <button className="link-btn" onClick={() => setPreviewId(null)}>
                back to draft
              </button>
            ) : (
              <small>your draft</small>
            )}
          </h2>
          <PhonePreview key={previewPost.id} post={previewPost} />
        </section>
      </div>
    </div>
  )
}

function Tile({ post, upcoming = false, selected, dragOver, onSelect, onDragOverId, onDrop }) {
  const draggable = upcoming && !post.ghost && post.status !== 'publishing'
  const cls = ['tile', upcoming && 'upcoming', post.ghost && 'ghost', selected && 'selected', dragOver && 'drag-over'].filter(Boolean).join(' ')
  return (
    <div
      role="button"
      tabIndex={0}
      className={cls}
      style={artStyle(post.asset)}
      data-testid={post.ghost ? 'tile-ghost' : `tile-${post.id}`}
      data-scheduled={post.scheduledAt ?? ''}
      aria-label={`${post.asset.label}${upcoming ? `, ${post.ghost ? 'draft' : post.status}, ${fmtDateTime(post.scheduledAt)}` : ', published'}`}
      draggable={draggable}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', post.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onDragOver={
        draggable
          ? (e) => {
              e.preventDefault()
              onDragOverId(post.id)
            }
          : undefined
      }
      onDragLeave={draggable ? () => onDragOverId(null) : undefined}
      onDrop={draggable ? (e) => onDrop(post.id, e) : undefined}
    >
      <span className="tile-label">{post.asset.label}</span>
      {post.type === 'reel' && <span className="tile-type" title="Reel">▶</span>}
      {post.type === 'carousel' && <span className="tile-type" title="Carousel">❐</span>}
      {upcoming && (
        <span className={`tile-badge s-${post.ghost ? 'ghost' : post.status}`}>
          {post.ghost ? '✎ ' : post.status === 'pending' ? '⧗ ' : post.status === 'failed' ? '⚠ ' : ''}
          {fmtCompact(post.scheduledAt)}
        </span>
      )}
    </div>
  )
}
