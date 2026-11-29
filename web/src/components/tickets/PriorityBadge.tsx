import { PRIORITY_LABELS } from '../../domain/ticket.ts'
import type { TicketPriority } from '../../domain/ticket.ts'
import { Badge } from '../ui/Badge.tsx'
import { Burst } from '../ui/Burst.tsx'
import { PRIORITY_TONE_CLASSES } from './ticketStyles.ts'

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <span className="inline-flex items-center gap-1">
      {priority === 'urgent' && <Burst className="size-6 shrink-0 text-pop" />}
      <Badge label={PRIORITY_LABELS[priority]} toneClass={PRIORITY_TONE_CLASSES[priority]} />
    </span>
  )
}
