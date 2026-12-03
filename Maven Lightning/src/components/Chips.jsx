// Status and sentiment always carry an icon + label, never color alone.
const STATUS = {
  draft: ['✎', 'Draft'],
  pending: ['⧗', 'Needs approval'],
  scheduled: ['◷', 'Scheduled'],
  publishing: ['↻', 'Publishing…'],
  published: ['✓', 'Published'],
  failed: ['⚠', 'Failed'],
}

export function StatusChip({ status }) {
  const [icon, label] = STATUS[status] ?? ['?', status]
  return (
    <span className={`chip chip-${status}`} data-testid="status-chip">
      <span aria-hidden>{icon}</span> {label}
    </span>
  )
}

const SENTIMENT = { positive: ['▲', 'Positive'], neutral: ['●', 'Neutral'], negative: ['▼', 'Negative'] }

export function SentimentChip({ sentiment }) {
  const [icon, label] = SENTIMENT[sentiment]
  return (
    <span className={`chip chip-${sentiment}`}>
      <span aria-hidden>{icon}</span> {label}
    </span>
  )
}
