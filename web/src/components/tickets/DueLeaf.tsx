import type { SlaUrgency } from '../../lib/ticketSla.ts'

interface DueLeafProps {
  dueDate?: string
  urgency: SlaUrgency
}

const DUE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const NO_DATE_LABEL = '--'

// The leaf carries the urgency in its ground: overdue is inverted ink, due today is marigold
const LEAF_TONE_CLASSES: Record<SlaUrgency, { body: string; band: string }> = {
  overdue: { body: 'bg-ink text-surface border-ink', band: 'bg-ink text-surface border-surface/40' },
  due_today: { body: 'bg-ochre-500 text-ink border-ink', band: 'bg-ochre-500 text-ink border-ink/40' },
  due_soon: { body: 'bg-surface text-ink border-ink', band: 'bg-accent-600 text-on-accent border-on-accent/50' },
  on_track: { body: 'bg-surface text-ink border-line-strong', band: 'bg-accent-600 text-on-accent border-on-accent/50' },
  completed: { body: 'bg-ash-200 text-ash-700 border-line-strong', band: 'bg-ash-700 text-surface border-surface/40' },
  none: { body: 'bg-ash-200 text-ash-700 border-line-strong', band: 'bg-ash-700 text-surface border-surface/40' },
}

// Splits an ISO date into day and month without a Date object so the shown day never shifts with the timezone
function splitDueDate(dueDate?: string): { day: string; month: string } | null {
  const match = dueDate ? DUE_DATE_PATTERN.exec(dueDate) : null
  if (!match) return null
  return { day: String(Number(match[3])), month: `TH${Number(match[2])}` }
}

export function DueLeaf({ dueDate, urgency }: DueLeafProps) {
  const parts = splitDueDate(dueDate)
  const tone = LEAF_TONE_CLASSES[urgency]

  return (
    <span
      aria-hidden="true"
      className={`flex w-12 shrink-0 flex-col overflow-hidden rounded-[10px] border ${tone.body}`}
    >
      <span
        className={`border-b border-dashed px-1 py-0.5 text-center text-[10px] font-bold tracking-wider ${tone.band}`}
      >
        {parts?.month ?? NO_DATE_LABEL}
      </span>
      <span className="py-1 text-center text-2xl leading-none font-bold tracking-tighter">{parts?.day ?? NO_DATE_LABEL}</span>
    </span>
  )
}
