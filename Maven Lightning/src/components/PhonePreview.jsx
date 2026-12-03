import { useState } from 'react'
import { ACCOUNT } from '../lib/mockData.js'
import { FORMATS, previewCaption } from '../lib/rules.js'
import { artStyle, fmtDateTime } from '../lib/format.js'

export function PhonePreview({ post }) {
  const [expanded, setExpanded] = useState(false)

  if (!post?.asset) {
    return (
      <div className="phone">
        <div className="phone-screen empty">Pick media to see the preview.</div>
      </div>
    )
  }

  const format = FORMATS[post.type]

  if (post.type === 'story') {
    return (
      <div className="phone" data-testid="preview">
        <div className="phone-screen story" style={artStyle(post.asset)}>
          <div className="story-progress"><span /></div>
          <div className="story-head">
            <span className="avatar sm" />
            <b>{ACCOUNT.handle}</b>
            <span className="muted-light">{post.scheduledAt ? fmtDateTime(post.scheduledAt) : 'not scheduled'}</span>
          </div>
          <div className="story-label">{post.asset.label}</div>
          {post.stickers?.length > 0 && (
            <div className="sticker" role="note">
              🔗 Link sticker. Can’t be published through the API.
            </div>
          )}
          <div className="story-reply">Send message</div>
        </div>
        <p className="aspect-note">Story · {format.aspectLabel}</p>
      </div>
    )
  }

  const { text, truncated } = previewCaption(post.caption)
  return (
    <div className="phone" data-testid="preview">
      <div className="phone-screen">
        <div className="post-head">
          <span className="avatar sm" />
          <b>{ACCOUNT.handle}</b>
          <span className="spacer" />
          <span aria-hidden>⋯</span>
        </div>
        <div className="post-media" style={{ ...artStyle(post.asset), aspectRatio: format.aspect }}>
          <span className="media-label">{post.asset.label}</span>
          {post.type === 'reel' && <span className="media-badge">▶ Reel</span>}
          {post.type === 'carousel' && (
            <span className="carousel-dots" aria-label="Carousel">
              <i className="on" />
              <i />
              <i />
            </span>
          )}
        </div>
        <div className="post-actions" aria-hidden>
          <span>♡</span>
          <span>💬</span>
          <span>➤</span>
          <span className="spacer" />
          <span>🔖</span>
        </div>
        {post.caption && (
          <p className="post-caption" data-testid="preview-caption">
            <b>{ACCOUNT.handle}</b> {expanded ? post.caption : text}
            {truncated && !expanded && (
              <>
                … <button className="more" onClick={() => setExpanded(true)}>more</button>
              </>
            )}
          </p>
        )}
        {post.firstComment && (
          <p className="post-comment">
            <b>{ACCOUNT.handle}</b> {post.firstComment}
          </p>
        )}
        <p className="post-time">{post.scheduledAt ? `Scheduled · ${fmtDateTime(post.scheduledAt)}` : 'Not scheduled'}</p>
      </div>
      <p className="aspect-note">
        {format.label} · {format.aspectLabel}
      </p>
    </div>
  )
}
