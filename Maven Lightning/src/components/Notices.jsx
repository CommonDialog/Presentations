// On-page notices: a strip across the top for persistent issues, toasts for events.
// No alert() anywhere. Error toasts stay until dismissed so nothing fails silently.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { log } from '../lib/log.js'

const NoticesContext = createContext(null)
const StripsContext = createContext([])
let nextId = 1

export function NoticesProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [strips, setStrips] = useState([])

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback(
    (kind, text) => {
      const id = nextId++
      ;(kind === 'error' ? log.error : log.info)('notice', text)
      setToasts((t) => [...t, { id, kind, text }])
      if (kind !== 'error') setTimeout(() => dismissToast(id), 4500)
      return id
    },
    [dismissToast],
  )
  const shownStrips = useRef(new Set())
  const showStrip = useCallback((strip) => {
    if (shownStrips.current.has(strip.id)) return
    shownStrips.current.add(strip.id)
    ;(strip.kind === 'error' ? log.error : log.warn)('strip', strip.text)
    setStrips((s) => [...s, strip])
  }, [])
  const dismissStrip = useCallback((id) => {
    shownStrips.current.delete(id)
    setStrips((s) => s.filter((x) => x.id !== id))
  }, [])

  // Anything that escapes a handler still lands on the page.
  useEffect(() => {
    const onError = (e) => showStrip({ id: `err-${nextId++}`, kind: 'error', text: `Unexpected error: ${e.message}` })
    const onRejection = (e) =>
      showStrip({ id: `err-${nextId++}`, kind: 'error', text: `Unexpected error: ${e.reason?.message ?? String(e.reason)}` })
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [showStrip])

  const api = useMemo(() => ({ toast, dismissToast, showStrip, dismissStrip }), [toast, dismissToast, showStrip, dismissStrip])

  return (
    <NoticesContext.Provider value={api}>
      <StripsContext.Provider value={strips}>{children}</StripsContext.Provider>
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'} data-testid="toast">
            <span aria-hidden>{t.kind === 'error' ? '⛔' : t.kind === 'success' ? '✓' : 'ℹ'}</span>
            <span className="toast-text">{t.text}</span>
            <button className="icon-btn" aria-label="Dismiss" onClick={() => dismissToast(t.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </NoticesContext.Provider>
  )
}

/** The strip across the top of the content area. */
export function StripArea() {
  const strips = useContext(StripsContext)
  const { dismissStrip } = useNotices()
  if (!strips.length) return null
  return (
    <div className="strips">
      {strips.map((s) => (
        <div key={s.id} className={`strip strip-${s.kind}`} role={s.kind === 'error' ? 'alert' : 'status'} data-testid={`strip-${s.id}`}>
          <span className="strip-icon" aria-hidden>
            {s.kind === 'error' ? '⛔' : '⚠'}
          </span>
          <span className="strip-text">{s.text}</span>
          {s.action && (
            <button className="btn btn-sm" onClick={s.action.onClick}>
              {s.action.label}
            </button>
          )}
          <button className="icon-btn" aria-label="Dismiss" onClick={() => dismissStrip(s.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  )
}

export function useNotices() {
  const ctx = useContext(NoticesContext)
  if (!ctx) throw new Error('useNotices must be used inside NoticesProvider')
  return ctx
}
