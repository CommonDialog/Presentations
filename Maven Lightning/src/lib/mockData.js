// Sample data for the demo. Seeded PRNG so every load looks the same; times are relative to "now".
import { DAY, HOUR, MINUTE, autoAssign } from './rules.js'

export function mulberry32(seed) {
  return function next() {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const ACCOUNT = { handle: 'lumen.coffee', name: 'Lumen Coffee Co.', bio: 'Small-batch roaster · Open 7am–6pm' }
export const TEAM = ['You', 'Priya', 'Sam', 'Jordan']

export const ASSETS = [
  { id: 'a1', label: 'Oat latte', from: '#d9b48f', to: '#7a4a2a' },
  { id: 'a2', label: 'Roastery floor', from: '#6b5444', to: '#211b17' },
  { id: 'a3', label: 'Pour-over', from: '#eed2b2', to: '#a06e44' },
  { id: 'a4', label: 'Holiday blend', from: '#c0485a', to: '#40202e' },
  { id: 'a5', label: 'Barista spotlight', from: '#f5d6ab', to: '#c47e48' },
  { id: 'a6', label: 'Morning light', from: '#ffd89e', to: '#ec8a5c' },
  { id: 'a7', label: 'Bean close-up', from: '#8a6a4a', to: '#2d1e12' },
  { id: 'a8', label: 'Patio', from: '#a7cdab', to: '#3e6b48' },
  { id: 'a9', label: 'Cold brew', from: '#4a3b36', to: '#b08258' },
]
const asset = (id) => ASSETS.find((a) => a.id === id)

// Recurring queue slots. day: 0 = Sunday.
export const QUEUE_SLOTS = [
  { day: 1, hour: 9, minute: 0 },
  { day: 2, hour: 12, minute: 30 },
  { day: 3, hour: 9, minute: 0 },
  { day: 4, hour: 12, minute: 30 },
  { day: 5, hour: 9, minute: 0 },
  { day: 6, hour: 10, minute: 0 },
]

function at(now, dayOffset, hour, minute = 0) {
  const d = new Date(now)
  d.setDate(d.getDate() + dayOffset)
  d.setHours(hour, minute, 0, 0)
  return d.getTime()
}

export function seedPosts(now) {
  const rand = mulberry32(7)
  const base = { reel: 9000, carousel: 5200, image: 3800 }
  const published = [
    [-1, 8, 'reel', 'a3', 'Pour-over, start to finish. Ninety seconds of patience. #pourover #coffee'],
    [-3, 12, 'carousel', 'a2', 'Inside the roastery on a Tuesday. Swipe for the cooling tray. #roastery'],
    [-5, 18, 'image', 'a1', 'The oat latte is back. #oatlatte'],
    [-7, 8, 'image', 'a7', 'Single origin, Huila, Colombia. Notes of red apple and cocoa.'],
    [-9, 12, 'reel', 'a9', 'Cold brew, 18 hours in 15 seconds. #coldbrew'],
    [-12, 9, 'image', 'a8', 'Patio season isn’t over yet.'],
    [-15, 19, 'carousel', 'a5', 'Meet the morning crew.'],
    [-18, 8, 'image', 'a6', 'First light, first pour.'],
    [-21, 12, 'reel', 'a4', 'The holiday blend is roasting. #holidayblend'],
  ].map(([d, h, type, a, caption], i) => {
    const reach = Math.round(base[type] * (0.75 + rand() * 0.5))
    const likes = Math.round(reach * (0.04 + rand() * 0.03))
    return {
      id: `p-pub-${i + 1}`,
      type,
      asset: asset(a),
      caption,
      firstComment: '',
      status: 'published',
      scheduledAt: at(now, d, h),
      publishedAt: at(now, d, h),
      metrics: {
        reach,
        impressions: Math.round(reach * (1.3 + rand() * 0.3)),
        likes,
        comments: Math.round(likes * 0.08),
        saves: Math.round(likes * (0.1 + rand() * 0.1)),
        shares: Math.round(likes * 0.06),
      },
    }
  })

  const upcoming = [
    {
      id: 'p-up-1',
      type: 'image',
      asset: asset('a1'),
      caption: 'Oat latte season is officially open. What are you ordering first? Tell us below and we might feature your order on Friday. #oatlatte #coffeeshop',
      firstComment: '#latteart #holidaydrinks #localcoffee',
      status: 'scheduled',
      scheduledAt: at(now, 1, 9),
      submittedBy: 'Jordan',
    },
    {
      id: 'p-up-2',
      type: 'carousel',
      asset: asset('a2'),
      caption: 'Behind the roast: five steps from green bean to your cup.',
      firstComment: '',
      status: 'scheduled',
      scheduledAt: at(now, 2, 12, 30),
      submittedBy: 'Sam',
    },
    {
      id: 'p-up-3',
      type: 'reel',
      asset: asset('a3'),
      caption: 'Pour-over in 30 seconds.',
      firstComment: '#pourover',
      status: 'pending',
      scheduledAt: at(now, 3, 18),
      submittedBy: 'Jordan',
    },
    {
      id: 'p-up-4',
      type: 'story',
      asset: asset('a4'),
      caption: '',
      firstComment: '',
      stickers: ['link'],
      note: 'Holiday menu, with a link sticker to the order page',
      status: 'scheduled',
      scheduledAt: at(now, 1, 15),
      submittedBy: 'Sam',
    },
    {
      id: 'p-draft-1',
      type: 'image',
      asset: asset('a5'),
      caption: 'Meet Ana, our head barista.',
      firstComment: '',
      status: 'draft',
      scheduledAt: null,
      submittedBy: 'You',
    },
  ]
  return [...published, ...upcoming]
}

/** Historical engagement samples: { day, hour, er }. Peaks weekday mornings, lunch and early evening. */
export function seedEngagementSamples() {
  const rand = mulberry32(42)
  const samples = []
  for (let i = 0; i < 900; i++) {
    const day = Math.floor(rand() * 7)
    const hour = 6 + Math.floor(rand() * 17)
    const weekend = day === 0 || day === 6
    let er = 0.026
    if (!weekend && hour >= 7 && hour <= 9) er += 0.022
    if (!weekend && hour >= 12 && hour <= 13) er += 0.012
    if (hour >= 18 && hour <= 20) er += 0.015
    if (weekend && hour >= 9 && hour <= 11) er += 0.018
    if (day === 2 || day === 4) er += 0.007
    if (hour >= 22) er -= 0.01
    samples.push({ day, hour, er: Math.max(0.004, er + (rand() - 0.5) * 0.018) })
  }
  return samples
}

export function seedDailyStats(now) {
  const rand = mulberry32(99)
  let followers = 11200
  const out = []
  for (let i = 179; i >= 0; i--) {
    followers += Math.round(10 + rand() * 22 - (rand() < 0.08 ? 35 : 0))
    const reach = Math.round(2600 + rand() * 1800 + (180 - i) * 6)
    out.push({ t: at(now, -i, 0), followers, reach, impressions: Math.round(reach * (1.35 + rand() * 0.3)) })
  }
  return out
}

export const STORY_STATS = [
  { label: 'Holiday blend teaser', started: 1240, completed: 812 },
  { label: 'Roast day', started: 980, completed: 655 },
  { label: 'Latte art poll', started: 1410, completed: 1003 },
  { label: 'Patio hours', started: 760, completed: 431 },
]

function thread(id, kind, handle, messages, extra = {}) {
  const userMsgs = messages.filter((m) => m.from === 'user')
  const routed = autoAssign({ kind, text: userMsgs.at(-1).text })
  return {
    id,
    kind,
    handle,
    messages,
    lastUserAt: Math.max(...userMsgs.map((m) => m.at)),
    assignee: routed.assignee,
    routedBy: routed.rule,
    viewer: null,
    privateReplied: false,
    context: null,
    ...extra,
  }
}

export function seedThreads(now) {
  return [
    thread('t1', 'comment', 'maya.brews', [{ from: 'user', text: 'This looks amazing!! Where can I order the holiday blend?', at: now - 2 * HOUR }], { context: 'Commented on your post "Oat latte"' }),
    thread('t2', 'dm', 'dan.k', [{ from: 'user', text: 'My order arrived damaged and nobody answered my email. Really disappointed.', at: now - 30 * HOUR }], { viewer: 'Priya' }),
    thread('t3', 'story_reply', 'lena.r', [{ from: 'user', text: '😍 need this', at: now - 5 * HOUR }], { context: 'Replied to your Story "Holiday blend"' }),
    thread('t4', 'mention', 'cafehopper', [{ from: 'user', text: 'Best flat white in town, thanks @lumen.coffee', at: now - 20 * HOUR }], { context: 'Mentioned you in their Story' }),
    thread('t5', 'ad_comment', 'tom.w', [{ from: 'user', text: 'Is it available in decaf?', at: now - 3 * HOUR }], { context: 'Commented on your ad "Holiday blend"' }),
    thread('t6', 'dm', 'greenleaf.cafe', [{ from: 'user', text: 'Hi! Do you do wholesale for small cafes?', at: now - 50 * MINUTE }]),
    thread('t7', 'dm', 'old.customer', [
      { from: 'user', text: 'hi', at: now - 9 * DAY },
      { from: 'brand', author: 'Sam', text: 'Hi! How can we help?', at: now - 9 * DAY + HOUR, via: 'DM' },
    ]),
    thread('t8', 'comment', 'r.okafor', [{ from: 'user', text: 'send me the link please', at: now - 8 * DAY }], { context: 'Commented on your post "Roastery floor"' }),
  ]
}

export function seedRules() {
  return [
    { id: 'r1', name: 'Holiday blend link', trigger: 'comment_keyword', keywords: ['link', 'order'], match: 'near', response: 'Here’s the holiday blend: https://lumen.example/holiday', gate: 'follow', enabled: true },
    { id: 'r2', name: 'Story mention thank-you', trigger: 'story_mention', keywords: [], match: 'exact', response: 'Thanks for the shout-out! Here’s 10% off your next bag: THANKS10', gate: 'none', enabled: true },
    { id: 'r3', name: 'Story reply follow-up', trigger: 'story_reply', keywords: [], match: 'exact', response: 'Glad you like it! Want the link to order?', gate: 'none', enabled: true },
    { id: 'r4', name: 'Opening hours', trigger: 'dm_keyword', keywords: ['hours', 'open'], match: 'exact', response: 'We’re open 7am to 6pm every day.', gate: 'none', enabled: true },
    { id: 'r5', name: 'Fallback', trigger: 'fallback', keywords: [], match: 'exact', response: 'Thanks for reaching out! A person on our team will reply soon.', gate: 'none', enabled: true },
  ]
}

export const ICE_BREAKERS = ['What are your hours?', 'Do you ship beans?', 'What’s on the holiday menu?']
