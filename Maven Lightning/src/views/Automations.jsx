import { useState } from 'react'
import { useNotices } from '../components/Notices.jsx'
import { ICE_BREAKERS, seedRules } from '../lib/mockData.js'
import { HOUR, LIMITS, TRIGGERS, evaluateAutomation, validateRule } from '../lib/rules.js'

const EVENT_TYPES = { comment: 'Someone comments on a post', dm: 'Someone sends a DM', story_reply: 'Someone replies to a Story', story_mention: 'Someone mentions you in their Story' }
const GATES = { none: 'None', follow: 'Follow-gate', email: 'Email-gate' }
const OUTCOME = { sent: ['✓', 'Sent'], gated: ['⧗', 'Gated'], blocked: ['⛔', 'Blocked'], none: ['●', 'No action'] }
const emptyRule = () => ({ name: '', trigger: 'comment_keyword', keywords: '', match: 'exact', response: '', gate: 'none' })

export function Automations() {
  const notices = useNotices()
  const [rules, setRules] = useState(seedRules)
  const [form, setForm] = useState(null)
  const [formErrors, setFormErrors] = useState([])
  const [iceBreakers, setIceBreakers] = useState(ICE_BREAKERS)
  const [newIce, setNewIce] = useState('')
  const [sim, setSim] = useState({ type: 'comment', text: 'Send me the link please!', hoursAgo: 0, isFollower: true, alreadyReplied: false })
  const [sentThisHour, setSentThisHour] = useState(0)
  const [result, setResult] = useState(null)

  const keywordTrigger = form && (form.trigger === 'comment_keyword' || form.trigger === 'dm_keyword')

  function toggle(id) {
    setRules((rs) => rs.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)))
  }

  function saveRule() {
    const rule = {
      ...form,
      id: crypto.randomUUID(),
      keywords: keywordTrigger ? form.keywords.split(',').map((k) => k.trim()).filter(Boolean) : [],
      enabled: true,
    }
    const errs = validateRule(rule)
    if (errs.length) {
      setFormErrors(errs)
      return
    }
    setRules((rs) => [...rs.filter((r) => r.trigger !== 'fallback'), rule, ...rs.filter((r) => r.trigger === 'fallback')])
    setForm(null)
    setFormErrors([])
    notices.toast('success', `Rule "${rule.name}" is live.`)
  }

  function addIceBreaker(e) {
    e.preventDefault()
    const q = newIce.trim()
    if (!q) return
    if (iceBreakers.length >= LIMITS.iceBreakersMax) {
      notices.toast('error', `Instagram shows up to ${LIMITS.iceBreakersMax} ice breakers. Remove one first.`)
      return
    }
    setIceBreakers((list) => [...list, q])
    setNewIce('')
  }

  function runSimulation(e) {
    e.preventDefault()
    const now = Date.now()
    const event = { ...sim, at: now - Number(sim.hoursAgo) * HOUR, sentThisHour }
    const r = evaluateAutomation(rules, event, now)
    setResult(r)
    if (r.outcome === 'sent' && sim.type === 'comment') setSentThisHour((n) => n + 1)
  }

  return (
    <div>
      <header className="page-head">
        <h1>Automations</h1>
        <p className="muted">Comment-to-DM, Story replies and keyword flows, inside Instagram’s messaging rules.</p>
      </header>

      <div className="auto-cols">
        <div>
          <section className="card">
            <div className="card-head">
              <h2>Rules</h2>
              {!form && (
                <button className="btn btn-sm" onClick={() => setForm(emptyRule())} data-testid="new-rule">
                  + New rule
                </button>
              )}
            </div>
            <p className="muted small">Rules run top to bottom. The first match wins. Fallback runs last.</p>
            <ul className="rule-list">
              {rules.map((r) => (
                <li key={r.id} className={`rule ${r.enabled ? '' : 'off'}`} data-testid={`rule-${r.id}`}>
                  <div className="rule-main">
                    <b>{r.name}</b>
                    <div className="muted small">
                      {TRIGGERS[r.trigger]}
                      {r.keywords.length > 0 && ` · ${r.match === 'near' ? 'near' : 'exact'} match: ${r.keywords.join(', ')}`}
                      {r.gate !== 'none' && ` · ${GATES[r.gate]}`}
                    </div>
                    <div className="rule-response">“{r.response}”</div>
                  </div>
                  <label className="switch">
                    <input type="checkbox" checked={r.enabled} onChange={() => toggle(r.id)} aria-label={`Enable ${r.name}`} />
                    <span>{r.enabled ? 'On' : 'Off'}</span>
                  </label>
                </li>
              ))}
            </ul>

            {form && (
              <div className="rule-form" data-testid="rule-form">
                <h3>New rule</h3>
                <label className="field">
                  <span className="label">Name</span>
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="rule-name" />
                </label>
                <label className="field">
                  <span className="label">Trigger</span>
                  <select value={form.trigger} onChange={(e) => setForm({ ...form, trigger: e.target.value })} data-testid="rule-trigger">
                    {Object.entries(TRIGGERS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                {keywordTrigger && (
                  <div className="field-row">
                    <label className="field grow">
                      <span className="label">Keywords <small>comma separated</small></span>
                      <input value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} data-testid="rule-keywords" />
                    </label>
                    <label className="field">
                      <span className="label">Match</span>
                      <select value={form.match} onChange={(e) => setForm({ ...form, match: e.target.value })}>
                        <option value="exact">Exact</option>
                        <option value="near">Near (1 typo)</option>
                      </select>
                    </label>
                  </div>
                )}
                <label className="field">
                  <span className="label">Reply <small>{form.response.length} / {LIMITS.dmMaxChars}</small></span>
                  <textarea rows={3} value={form.response} onChange={(e) => setForm({ ...form, response: e.target.value })} data-testid="rule-response" />
                </label>
                <label className="field">
                  <span className="label">Gate</span>
                  <select value={form.gate} onChange={(e) => setForm({ ...form, gate: e.target.value })}>
                    {Object.entries(GATES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                {formErrors.length > 0 && (
                  <div className="form-errors" role="alert" data-testid="rule-errors">
                    <ul>
                      {formErrors.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="actions">
                  <button className="btn btn-primary" onClick={saveRule} data-testid="save-rule">
                    Save rule
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      setForm(null)
                      setFormErrors([])
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="card">
            <h2>Ice breakers</h2>
            <p className="muted small">Tappable questions shown to people who haven’t messaged you before. Up to {LIMITS.iceBreakersMax}.</p>
            <ul className="ice-list">
              {iceBreakers.map((q) => (
                <li key={q}>
                  <span className="ice">{q}</span>
                  <button className="icon-btn" aria-label={`Remove ${q}`} onClick={() => setIceBreakers((l) => l.filter((x) => x !== q))}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <form className="reply-row" onSubmit={addIceBreaker}>
              <input value={newIce} onChange={(e) => setNewIce(e.target.value)} placeholder="Add a question" />
              <button className="btn btn-sm">Add</button>
            </form>
          </section>
        </div>

        <section className="card simulator" aria-label="Simulator">
          <h2>Test an event</h2>
          <p className="muted small">See exactly what the automation does, and which Instagram limit stops it when it can’t.</p>
          <form onSubmit={runSimulation}>
            <label className="field">
              <span className="label">Event</span>
              <select value={sim.type} onChange={(e) => setSim({ ...sim, type: e.target.value })} data-testid="sim-type">
                {Object.entries(EVENT_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">Their message</span>
              <input value={sim.text} onChange={(e) => setSim({ ...sim, text: e.target.value })} data-testid="sim-text" />
            </label>
            <label className="field">
              <span className="label">How long ago (hours)</span>
              <input type="number" min="0" value={sim.hoursAgo} onChange={(e) => setSim({ ...sim, hoursAgo: e.target.value })} data-testid="sim-hours" />
            </label>
            <label className="checkbox">
              <input type="checkbox" checked={sim.isFollower} onChange={(e) => setSim({ ...sim, isFollower: e.target.checked })} data-testid="sim-follower" />
              They follow the account
            </label>
            {sim.type === 'comment' && (
              <label className="checkbox">
                <input type="checkbox" checked={sim.alreadyReplied} onChange={(e) => setSim({ ...sim, alreadyReplied: e.target.checked })} />
                This comment already got a private reply
              </label>
            )}
            <div className="actions">
              <button className="btn btn-primary" data-testid="sim-run">
                Run
              </button>
              <span className="muted small">
                Private replies this hour: {sentThisHour} / {LIMITS.privateRepliesPerHour}
              </span>
            </div>
          </form>

          {result && (
            <div className={`sim-result outcome-${result.outcome}`} data-testid="sim-result" role="status">
              <div className="sim-outcome">
                <span aria-hidden>{OUTCOME[result.outcome][0]}</span> <b>{OUTCOME[result.outcome][1]}</b>
                {result.rule && <span className="muted"> · rule “{result.rule.name}”</span>}
                {result.keyword && <span className="muted"> · matched “{result.keyword}”</span>}
              </div>
              {result.message && <div className="bubble brand">{result.message}</div>}
              {result.reason && <p className="small">{result.reason}</p>}
              {result.outcome === 'sent' && sim.type === 'comment' && (
                <p className="muted small">Follow-ups need them to reply first. That reply opens the 24-hour messaging window.</p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
