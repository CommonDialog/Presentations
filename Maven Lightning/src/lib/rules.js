// Pure domain logic: Instagram limits, scheduling math, automation decisions.
// Everything here is deterministic (time is passed in) so it can be unit tested.

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

export const LIMITS = Object.freeze({
  captionMaxChars: 2200,
  hashtagsMax: 30,
  privateReplyWindowMs: 7 * DAY,
  privateRepliesPerHour: 750,
  messagingWindowMs: 24 * HOUR,
  humanAgentWindowMs: 7 * DAY,
  // Feed captions collapse after roughly two lines; 125 characters is a common approximation.
  captionPreviewChars: 125,
  iceBreakersMax: 4,
  dmMaxChars: 1000,
})

export const FORMATS = Object.freeze({
  image: { label: 'Image', aspect: '4 / 5', aspectLabel: '4:5', feed: true },
  carousel: { label: 'Carousel', aspect: '4 / 5', aspectLabel: '4:5', feed: true },
  reel: { label: 'Reel', aspect: '9 / 16', aspectLabel: '9:16', feed: true },
  story: { label: 'Story', aspect: '9 / 16', aspectLabel: '9:16', feed: false },
})

// ---------- Publishing ----------

export function countHashtags(text = '') {
  return (text.match(/#[\p{L}\p{N}_]+/gu) ?? []).length
}

export function validatePost(post, { now = Date.now(), checkTime = false } = {}) {
  const errors = []
  if (!FORMATS[post.type]) errors.push(`Unknown format "${post.type}".`)
  if (!post.asset) errors.push('Choose media from the asset library.')

  const caption = post.caption ?? ''
  if (caption.length > LIMITS.captionMaxChars) {
    errors.push(`Caption is ${caption.length} characters. Instagram allows ${LIMITS.captionMaxChars}.`)
  }
  const tags = countHashtags(caption)
  if (tags > LIMITS.hashtagsMax) {
    errors.push(`Caption has ${tags} hashtags. Instagram allows ${LIMITS.hashtagsMax}.`)
  }

  const firstComment = post.firstComment ?? ''
  const commentTags = countHashtags(firstComment)
  if (commentTags > LIMITS.hashtagsMax) {
    errors.push(`First comment has ${commentTags} hashtags. Instagram allows ${LIMITS.hashtagsMax}.`)
  }

  if (post.type === 'story') {
    if (caption) errors.push("Stories don't have captions. Remove the caption.")
    if (firstComment) errors.push("Stories don't have comments. Remove the first comment.")
    if (post.stickers?.length) {
      errors.push("Stories published through the API can't include interactive stickers (link, poll, quiz). Remove the sticker or post this Story manually.")
    }
  }

  if (checkTime) {
    if (post.scheduledAt == null || Number.isNaN(post.scheduledAt)) errors.push('Pick a publish time.')
    else if (post.scheduledAt <= now) errors.push('That publish time is in the past.')
  }
  return errors
}

export function previewCaption(caption = '', limit = LIMITS.captionPreviewChars) {
  if (caption.length <= limit) return { text: caption, truncated: false }
  const cut = caption.slice(0, limit)
  const lastSpace = cut.lastIndexOf(' ')
  return { text: (lastSpace > limit * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd(), truncated: true }
}

const ACTIVE = new Set(['scheduled', 'pending', 'publishing', 'failed'])

function takenTimes(posts) {
  return new Set(posts.filter((p) => p.scheduledAt != null && ACTIVE.has(p.status)).map((p) => p.scheduledAt))
}

export function swapSchedule(posts, aId, bId) {
  if (aId === bId) return posts
  const a = posts.find((p) => p.id === aId)
  const b = posts.find((p) => p.id === bId)
  if (!a || !b) throw new Error('Could not swap: post not found.')
  for (const p of [a, b]) {
    if (p.scheduledAt == null || !ACTIVE.has(p.status) || p.status === 'publishing') {
      throw new Error(`"${p.asset?.label ?? p.id}" can't be moved while it is ${p.status}.`)
    }
  }
  return posts.map((p) => {
    if (p.id === aId) return { ...p, scheduledAt: b.scheduledAt }
    if (p.id === bId) return { ...p, scheduledAt: a.scheduledAt }
    return p
  })
}

function slotMinutes(s) {
  return s.hour * 60 + s.minute
}

/** All open queue slots between now and now + days. */
export function openQueueSlots(slots, posts, now, days) {
  const taken = takenTimes(posts)
  const sorted = [...slots].sort((a, b) => slotMinutes(a) - slotMinutes(b))
  const out = []
  for (let i = 0; i < days; i++) {
    const d = new Date(now)
    d.setDate(d.getDate() + i)
    for (const s of sorted) {
      if (s.day !== d.getDay()) continue
      const t = new Date(d)
      t.setHours(s.hour, s.minute, 0, 0)
      const ms = t.getTime()
      if (ms > now && !taken.has(ms)) out.push(ms)
    }
  }
  return out
}

export function nextOpenQueueSlot(slots, posts, now, horizonDays = 28) {
  return openQueueSlots(slots, posts, now, horizonDays)[0] ?? null
}

// ---------- Best time to publish ----------

export function buildHeatmap(samples, hours = range(6, 23)) {
  const cells = []
  for (let day = 0; day < 7; day++) {
    for (const hour of hours) {
      const s = samples.filter((x) => x.day === day && x.hour === hour)
      cells.push({ day, hour, count: s.length, avg: s.length ? s.reduce((a, x) => a + x.er, 0) / s.length : null })
    }
  }
  return { hours, cells }
}

export function rankSlots(heat, minSamples = 3) {
  return heat.cells.filter((c) => c.avg != null && c.count >= minSamples).sort((a, b) => b.avg - a.avg)
}

export function nextOccurrence(day, hour, now, minute = 0) {
  const d = new Date(now)
  d.setHours(hour, minute, 0, 0)
  d.setDate(d.getDate() + ((day - d.getDay() + 7) % 7))
  if (d.getTime() <= now) d.setDate(d.getDate() + 7)
  return d.getTime()
}

/** Highest-engagement weekday/hour whose next occurrence isn't within an hour of another post. */
export function pickBestTime(heat, posts, now) {
  const active = posts.filter((p) => p.scheduledAt != null && ACTIVE.has(p.status))
  for (const cell of rankSlots(heat)) {
    const at = nextOccurrence(cell.day, cell.hour, now)
    if (!active.some((p) => Math.abs(p.scheduledAt - at) < HOUR)) return { at, cell }
  }
  return null
}

// ---------- Messaging rules ----------

export function messagingWindow(lastUserAt, now) {
  const elapsed = now - lastUserAt
  if (elapsed < LIMITS.messagingWindowMs) return { state: 'open', msLeft: LIMITS.messagingWindowMs - elapsed }
  if (elapsed < LIMITS.humanAgentWindowMs) return { state: 'human_agent', msLeft: LIMITS.humanAgentWindowMs - elapsed }
  return { state: 'closed', msLeft: 0 }
}

export function privateReplyStatus({ commentAt, alreadyReplied }, now, sentThisHour = 0) {
  if (alreadyReplied) return { allowed: false, reason: 'This comment already got its one private reply.' }
  if (now - commentAt > LIMITS.privateReplyWindowMs) {
    return { allowed: false, reason: 'Comment is more than 7 days old. Private replies are no longer allowed.' }
  }
  if (sentThisHour >= LIMITS.privateRepliesPerHour) {
    return { allowed: false, reason: `Hourly cap reached: ${LIMITS.privateRepliesPerHour} private replies per hour.` }
  }
  return { allowed: true, reason: null, msLeft: LIMITS.privateReplyWindowMs - (now - commentAt) }
}

export function levenshtein(a, b) {
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

function tokens(text) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
}

/** Returns the matched keyword, or null. Near match allows one typo on keywords of 4+ letters. */
export function matchKeyword(text = '', keywords = [], mode = 'exact') {
  const words = tokens(text)
  for (const raw of keywords) {
    const kw = raw.toLowerCase().trim()
    if (!kw) continue
    for (const w of words) {
      if (w === kw) return raw
      if (mode === 'near' && kw.length >= 4 && levenshtein(w, kw) <= 1) return raw
    }
  }
  return null
}

const POSITIVE = new Set(['love', 'loved', 'amazing', 'great', 'best', 'awesome', 'thanks', 'thank', 'delicious', 'perfect', 'beautiful', 'wow', 'good', 'nice', 'favorite', 'favourite', 'excellent'])
const NEGATIVE = new Set(['damaged', 'disappointed', 'disappointing', 'bad', 'worst', 'terrible', 'awful', 'late', 'broken', 'refund', 'rude', 'hate', 'angry', 'nobody', 'wrong', 'cold', 'stale', 'missing'])
const NEGATORS = new Set(['not', 'never', 'no', "isn't", "wasn't", 'dont', "don't"])
const POSITIVE_EMOJI = ['😍', '❤️', '🔥', '🙌', '😋', '🥰']
const NEGATIVE_EMOJI = ['😡', '😠', '👎', '😞']

export function classifySentiment(text = '') {
  let score = 0
  for (const e of POSITIVE_EMOJI) if (text.includes(e)) score++
  for (const e of NEGATIVE_EMOJI) if (text.includes(e)) score--
  const words = text.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean)
  words.forEach((w, i) => {
    const flipped = i > 0 && NEGATORS.has(words[i - 1])
    if (POSITIVE.has(w)) score += flipped ? -1 : 1
    else if (NEGATIVE.has(w)) score += flipped ? 1 : -1
  })
  return score > 0 ? 'positive' : score < 0 ? 'negative' : 'neutral'
}

export const ROUTING_RULES = [
  { when: 'Negative sentiment → Support', assignee: 'Priya', test: ({ sentiment }) => sentiment === 'negative' },
  { when: 'Ad comment → Paid social', assignee: 'Sam', test: ({ kind }) => kind === 'ad_comment' },
  { when: 'Mentions wholesale → Sales', assignee: 'Jordan', test: ({ text }) => /\b(wholesale|bulk)\b/i.test(text) },
]

export function autoAssign({ kind, text }) {
  const sentiment = classifySentiment(text)
  const rule = ROUTING_RULES.find((r) => r.test({ kind, text, sentiment }))
  return rule ? { assignee: rule.assignee, rule: rule.when } : { assignee: null, rule: null }
}

// ---------- Automations ----------

export const TRIGGERS = Object.freeze({
  comment_keyword: 'Comment keyword → private reply',
  dm_keyword: 'DM keyword',
  story_reply: 'Story reply',
  story_mention: 'Story mention',
  fallback: 'Fallback (unmatched DMs)',
})

export function validateRule(rule) {
  const errors = []
  if (!rule.name?.trim()) errors.push('Give the rule a name.')
  if (!TRIGGERS[rule.trigger]) errors.push('Pick a trigger.')
  if ((rule.trigger === 'comment_keyword' || rule.trigger === 'dm_keyword') && !rule.keywords?.some((k) => k.trim())) {
    errors.push('Keyword triggers need at least one keyword.')
  }
  if (!rule.response?.trim()) errors.push('Write the reply the automation sends.')
  else if (rule.response.length > LIMITS.dmMaxChars) errors.push(`Reply is ${rule.response.length} characters. Keep it under ${LIMITS.dmMaxChars}.`)
  return errors
}

/**
 * Decide what an automation does with an inbound event.
 * event: { type: 'comment'|'dm'|'story_reply'|'story_mention', text, at, isFollower, alreadyReplied, sentThisHour }
 */
export function evaluateAutomation(rules, event, now) {
  const enabled = rules.filter((r) => r.enabled)
  let rule = null
  let keyword = null

  const byKeyword = (trigger) => {
    for (const r of enabled.filter((x) => x.trigger === trigger)) {
      const k = matchKeyword(event.text, r.keywords, r.match)
      if (k) return [r, k]
    }
    return [null, null]
  }

  if (event.type === 'comment') [rule, keyword] = byKeyword('comment_keyword')
  else if (event.type === 'dm') {
    ;[rule, keyword] = byKeyword('dm_keyword')
    if (!rule) rule = enabled.find((r) => r.trigger === 'fallback') ?? null
  } else rule = enabled.find((r) => r.trigger === event.type) ?? null

  if (!rule) {
    return {
      outcome: 'none',
      reason: event.type === 'comment' ? 'No comment rule matched, so no private reply is sent.' : 'No enabled rule handles this event.',
    }
  }

  if (event.type === 'comment') {
    const s = privateReplyStatus({ commentAt: event.at, alreadyReplied: event.alreadyReplied }, now, event.sentThisHour ?? 0)
    if (!s.allowed) return { outcome: 'blocked', rule, keyword, reason: s.reason }
  } else if (messagingWindow(event.at, now).state !== 'open') {
    return { outcome: 'blocked', rule, keyword, reason: "Outside the 24-hour messaging window. Automations can't message after it closes." }
  }

  if (rule.gate === 'follow' && !event.isFollower) {
    return {
      outcome: 'gated',
      rule,
      keyword,
      message: 'Thanks! Follow us, then tap "I followed" and the link is yours.',
      reason: "Follow-gate: this person doesn't follow the account yet. They have to tap the button, which reopens the conversation.",
    }
  }
  if (rule.gate === 'email') {
    return { outcome: 'gated', rule, keyword, message: "Drop your email and we'll send it right over.", reason: 'Email-gate: collecting an email before delivery.' }
  }
  return { outcome: 'sent', rule, keyword, message: rule.response, reason: null }
}

// ---------- Analytics ----------

export function engagementRate(m) {
  if (!m?.reach) return 0
  return (m.likes + m.comments + m.saves + m.shares) / m.reach
}

export function formatDuration(ms) {
  const totalMin = Math.max(0, Math.floor(ms / MINUTE))
  const d = Math.floor(totalMin / (24 * 60))
  const h = Math.floor((totalMin % (24 * 60)) / 60)
  const m = totalMin % 60
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  return `${m}m`
}

export function range(from, toExclusive) {
  return Array.from({ length: toExclusive - from }, (_, i) => from + i)
}
