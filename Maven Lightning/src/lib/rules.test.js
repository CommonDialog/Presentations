import { describe, expect, it } from 'vitest'
import {
  DAY,
  HOUR,
  LIMITS,
  autoAssign,
  buildHeatmap,
  classifySentiment,
  countHashtags,
  engagementRate,
  evaluateAutomation,
  formatDuration,
  levenshtein,
  matchKeyword,
  messagingWindow,
  nextOccurrence,
  nextOpenQueueSlot,
  openQueueSlots,
  pickBestTime,
  previewCaption,
  privateReplyStatus,
  rankSlots,
  swapSchedule,
  validatePost,
  validateRule,
} from './rules.js'
import { postsReducer } from './posts.js'
import { createMockInstagram, PublishError } from './mockInstagram.js'
import { fmtCompact } from './format.js'

describe('fmtCompact', () => {
  it('drops :00 and keeps minutes otherwise', () => {
    expect(fmtCompact(new Date(2026, 11, 6, 18, 0).getTime())).toBe('Sun 6 PM')
    expect(fmtCompact(new Date(2026, 11, 5, 12, 30).getTime())).toBe('Sat 12:30 PM')
    expect(fmtCompact(new Date(2026, 11, 5, 0, 5).getTime())).toBe('Sat 12:05 AM')
  })
})
import { seedRules } from './mockData.js'

// Wednesday, Dec 2 2026, 10:00 local time
const NOW = new Date(2026, 11, 2, 10, 0, 0, 0).getTime()
const asset = { id: 'a1', label: 'Oat latte', from: '#000', to: '#fff' }
const post = (over = {}) => ({ id: 'p1', type: 'image', asset, caption: 'hello', firstComment: '', status: 'scheduled', scheduledAt: NOW + HOUR, ...over })

describe('validatePost', () => {
  it('accepts a normal post', () => {
    expect(validatePost(post(), { now: NOW, checkTime: true })).toEqual([])
  })
  it('requires media', () => {
    expect(validatePost(post({ asset: null }))).toContain('Choose media from the asset library.')
  })
  it('enforces the 2,200 character caption limit', () => {
    expect(validatePost(post({ caption: 'x'.repeat(2200) }))).toEqual([])
    expect(validatePost(post({ caption: 'x'.repeat(2201) }))[0]).toMatch(/2201 characters/)
  })
  it('enforces 30 hashtags in caption and first comment separately', () => {
    const tags = (n) => Array.from({ length: n }, (_, i) => `#t${i}`).join(' ')
    expect(validatePost(post({ caption: tags(30), firstComment: tags(30) }))).toEqual([])
    expect(validatePost(post({ caption: tags(31) }))[0]).toMatch(/31 hashtags/)
    expect(validatePost(post({ firstComment: tags(31) }))[0]).toMatch(/First comment has 31/)
  })
  it('rejects Story stickers, captions and comments', () => {
    const errs = validatePost(post({ type: 'story', caption: 'x', firstComment: 'y', stickers: ['link'] }))
    expect(errs).toHaveLength(3)
    expect(errs.join(' ')).toMatch(/interactive stickers/)
  })
  it('checks the publish time only when asked', () => {
    expect(validatePost(post({ scheduledAt: NOW - 1 }), { now: NOW })).toEqual([])
    expect(validatePost(post({ scheduledAt: NOW - 1 }), { now: NOW, checkTime: true })).toContain('That publish time is in the past.')
    expect(validatePost(post({ scheduledAt: null }), { now: NOW, checkTime: true })).toContain('Pick a publish time.')
  })
})

describe('captions', () => {
  it('counts unicode hashtags', () => {
    expect(countHashtags('#café #coffee_time not#this? #2026')).toBe(4)
  })
  it('truncates long captions on a word boundary', () => {
    const short = previewCaption('short')
    expect(short).toEqual({ text: 'short', truncated: false })
    const long = previewCaption('word '.repeat(60))
    expect(long.truncated).toBe(true)
    expect(long.text.length).toBeLessThanOrEqual(LIMITS.captionPreviewChars)
    expect(long.text.endsWith('word')).toBe(true)
  })
})

describe('scheduling', () => {
  it('swaps two scheduled posts', () => {
    const posts = [post({ id: 'a', scheduledAt: 1 }), post({ id: 'b', scheduledAt: 2 })]
    const out = swapSchedule(posts, 'a', 'b')
    expect(out.find((p) => p.id === 'a').scheduledAt).toBe(2)
    expect(out.find((p) => p.id === 'b').scheduledAt).toBe(1)
  })
  it('refuses to move published posts', () => {
    const posts = [post({ id: 'a' }), post({ id: 'b', status: 'published' })]
    expect(() => swapSchedule(posts, 'a', 'b')).toThrow(/published/)
  })
  it('finds the next open queue slot, skipping taken ones', () => {
    const slots = [{ day: 3, hour: 9, minute: 0 }, { day: 3, hour: 12, minute: 0 }, { day: 4, hour: 9, minute: 0 }]
    // Wed 9:00 already passed at 10:00, so Wed 12:00 is next.
    const wedNoon = new Date(2026, 11, 2, 12, 0).getTime()
    expect(nextOpenQueueSlot(slots, [], NOW)).toBe(wedNoon)
    // Take Wed noon; Thu 9:00 is next.
    const thu9 = new Date(2026, 11, 3, 9, 0).getTime()
    expect(nextOpenQueueSlot(slots, [post({ scheduledAt: wedNoon })], NOW)).toBe(thu9)
    // A published post at that time doesn't block the slot.
    expect(nextOpenQueueSlot(slots, [post({ scheduledAt: wedNoon, status: 'published' })], NOW)).toBe(wedNoon)
    // 7-day horizon from Wed 10:00 covers Wed noon and Thu 9:00; next Wed is day 7, outside it.
    expect(openQueueSlots(slots, [], NOW, 7)).toEqual([wedNoon, thu9])
  })
  it('returns null when no slot exists', () => {
    expect(nextOpenQueueSlot([], [], NOW)).toBeNull()
  })
  it('computes the next weekday/hour occurrence', () => {
    expect(nextOccurrence(3, 9, NOW)).toBe(new Date(2026, 11, 9, 9).getTime()) // Wed 9 passed -> next week
    expect(nextOccurrence(3, 18, NOW)).toBe(new Date(2026, 11, 2, 18).getTime())
    expect(nextOccurrence(5, 8, NOW)).toBe(new Date(2026, 11, 4, 8).getTime())
  })
  it('picks the best time and skips slots near existing posts', () => {
    const samples = [
      ...Array(5).fill({ day: 4, hour: 8, er: 0.09 }),
      ...Array(5).fill({ day: 5, hour: 8, er: 0.05 }),
      ...Array(2).fill({ day: 6, hour: 8, er: 0.99 }), // too few samples to count
    ]
    const heat = buildHeatmap(samples)
    expect(rankSlots(heat)[0]).toMatchObject({ day: 4, hour: 8 })
    const thu8 = new Date(2026, 11, 3, 8).getTime()
    expect(pickBestTime(heat, [], NOW).at).toBe(thu8)
    const fri8 = new Date(2026, 11, 4, 8).getTime()
    expect(pickBestTime(heat, [post({ scheduledAt: thu8 + 30 * 60_000 })], NOW).at).toBe(fri8)
  })
})

describe('messaging limits', () => {
  it('tracks the 24-hour and 7-day human agent windows', () => {
    expect(messagingWindow(NOW - 2 * HOUR, NOW)).toEqual({ state: 'open', msLeft: 22 * HOUR })
    expect(messagingWindow(NOW - 30 * HOUR, NOW).state).toBe('human_agent')
    expect(messagingWindow(NOW - 8 * DAY, NOW).state).toBe('closed')
  })
  it('allows one private reply per comment within 7 days under the hourly cap', () => {
    expect(privateReplyStatus({ commentAt: NOW - HOUR, alreadyReplied: false }, NOW, 0).allowed).toBe(true)
    expect(privateReplyStatus({ commentAt: NOW - HOUR, alreadyReplied: true }, NOW).reason).toMatch(/one private reply/)
    expect(privateReplyStatus({ commentAt: NOW - 8 * DAY, alreadyReplied: false }, NOW).reason).toMatch(/7 days/)
    expect(privateReplyStatus({ commentAt: NOW - HOUR, alreadyReplied: false }, NOW, 750).reason).toMatch(/750/)
  })
})

describe('keywords and sentiment', () => {
  it('computes edit distance', () => {
    expect(levenshtein('link', 'lnik')).toBe(2)
    expect(levenshtein('link', 'linkk')).toBe(1)
    expect(levenshtein('', 'abc')).toBe(3)
  })
  it('matches exact and near keywords', () => {
    expect(matchKeyword('Send me the LINK pls', ['link'])).toBe('link')
    expect(matchKeyword('send me the lnk', ['link'], 'exact')).toBeNull()
    expect(matchKeyword('send me the lnk', ['link'], 'near')).toBe('link')
    expect(matchKeyword('blinking lights', ['link'], 'exact')).toBeNull()
    expect(matchKeyword('opn?', ['open'], 'near')).toBe('open')
  })
  it('classifies sentiment with negation', () => {
    expect(classifySentiment('This looks amazing!!')).toBe('positive')
    expect(classifySentiment('Arrived damaged. Really disappointed.')).toBe('negative')
    expect(classifySentiment('not good at all')).toBe('negative')
    expect(classifySentiment('Is it available in decaf?')).toBe('neutral')
    expect(classifySentiment('😍 need this')).toBe('positive')
  })
  it('routes threads by rule', () => {
    expect(autoAssign({ kind: 'dm', text: 'This was terrible' }).assignee).toBe('Priya')
    expect(autoAssign({ kind: 'ad_comment', text: 'price?' }).assignee).toBe('Sam')
    expect(autoAssign({ kind: 'dm', text: 'Do you do wholesale?' }).assignee).toBe('Jordan')
    expect(autoAssign({ kind: 'dm', text: 'hello' })).toEqual({ assignee: null, rule: null })
  })
})

describe('automations', () => {
  const rules = seedRules()
  const ev = (over) => ({ type: 'comment', text: 'link please', at: NOW, isFollower: true, alreadyReplied: false, sentThisHour: 0, ...over })

  it('sends the comment-to-DM reply to followers', () => {
    const r = evaluateAutomation(rules, ev(), NOW)
    expect(r.outcome).toBe('sent')
    expect(r.rule.id).toBe('r1')
  })
  it('follow-gates non-followers', () => {
    expect(evaluateAutomation(rules, ev({ isFollower: false }), NOW).outcome).toBe('gated')
  })
  it('blocks private replies on comments older than 7 days', () => {
    const r = evaluateAutomation(rules, ev({ at: NOW - 8 * DAY }), NOW)
    expect(r.outcome).toBe('blocked')
    expect(r.reason).toMatch(/7 days/)
  })
  it('does nothing when no comment rule matches', () => {
    expect(evaluateAutomation(rules, ev({ text: 'nice pic' }), NOW).outcome).toBe('none')
  })
  it('falls back for unmatched DMs, and respects the 24-hour window', () => {
    expect(evaluateAutomation(rules, ev({ type: 'dm', text: 'random question' }), NOW).rule.id).toBe('r5')
    expect(evaluateAutomation(rules, ev({ type: 'dm', text: 'what are your hours' }), NOW).rule.id).toBe('r4')
    expect(evaluateAutomation(rules, ev({ type: 'dm', text: 'hours', at: NOW - 25 * HOUR }), NOW).outcome).toBe('blocked')
  })
  it('ignores disabled rules', () => {
    const off = rules.map((r) => (r.id === 'r2' ? { ...r, enabled: false } : r))
    expect(evaluateAutomation(off, ev({ type: 'story_mention', text: '' }), NOW).outcome).toBe('none')
  })
  it('validates new rules', () => {
    expect(validateRule({ name: '', trigger: 'dm_keyword', keywords: [], response: '' })).toHaveLength(3)
    expect(validateRule({ name: 'x', trigger: 'story_reply', keywords: [], response: 'hi' })).toEqual([])
    expect(validateRule({ name: 'x', trigger: 'story_reply', response: 'y'.repeat(1001) })[0]).toMatch(/1001/)
  })
})

describe('analytics helpers', () => {
  it('computes engagement rate', () => {
    expect(engagementRate({ reach: 1000, likes: 40, comments: 5, saves: 3, shares: 2 })).toBe(0.05)
    expect(engagementRate({ reach: 0 })).toBe(0)
  })
  it('formats durations', () => {
    expect(formatDuration(22 * HOUR + 5 * 60_000)).toBe('22h 5m')
    expect(formatDuration(3 * DAY + 4 * HOUR)).toBe('3d 4h')
    expect(formatDuration(-5)).toBe('0m')
  })
})

describe('postsReducer', () => {
  it('adds, updates and rejects unknown actions', () => {
    let s = postsReducer([], { type: 'add', post: post() })
    s = postsReducer(s, { type: 'update', id: 'p1', patch: { status: 'published' } })
    expect(s[0].status).toBe('published')
    expect(() => postsReducer(s, { type: 'update', id: 'nope', patch: {} })).toThrow(/not found/)
    expect(() => postsReducer(s, { type: 'bogus' })).toThrow(/Unknown/)
  })
})

describe('mock Instagram adapter', () => {
  it('publishes valid posts and rejects invalid ones with the reason', async () => {
    const ig = createMockInstagram({ latencyMs: 0, clock: () => NOW })
    await expect(ig.publish(post())).resolves.toMatchObject({ publishedAt: NOW })
    await expect(ig.publish(post({ type: 'story', caption: '', stickers: ['link'] }))).rejects.toBeInstanceOf(PublishError)
  })
})
