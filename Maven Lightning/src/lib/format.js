const LOCALE = 'en-US'

const dateTime = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const shortTime = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const timeOnly = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' })
const dayLong = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', month: 'short', day: 'numeric' })
const dateShort = new Intl.DateTimeFormat(LOCALE, { month: 'short', day: 'numeric' })
const number = new Intl.NumberFormat(LOCALE)

export const fmtDateTime = (ms) => dateTime.format(ms)
export const fmtShort = (ms) => shortTime.format(ms)
export const fmtTime = (ms) => timeOnly.format(ms)
export const fmtDay = (ms) => dayLong.format(ms)
export const fmtDate = (ms) => dateShort.format(ms)
export const fmtNum = (n) => number.format(Math.round(n))
export const fmtPct = (x, digits = 1) => `${(x * 100).toFixed(digits)}%`

export function fmtAgo(ms, now = Date.now()) {
  const s = (now - ms) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const hourLabel = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`

/** "Sun 6 PM", "Sat 12:30 PM": short enough for a grid tile badge. */
export function fmtCompact(ms) {
  const d = new Date(ms)
  const h = d.getHours()
  const m = d.getMinutes()
  return `${DAY_NAMES[d.getDay()]} ${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`
}

export function artStyle(asset) {
  if (!asset) return { background: '#e9e6e1' }
  return { backgroundImage: `linear-gradient(135deg, ${asset.from}, ${asset.to})` }
}
