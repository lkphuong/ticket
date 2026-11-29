import { STATUS_LABELS, TICKET_STATUSES } from '../../domain/ticket.ts'
import type { Ticket } from '../../domain/ticket.ts'
import { countByStatus } from '../../lib/ticketStats.ts'
import { Panel } from '../ui/Panel.tsx'
import { STATUS_MARK_CLASSES } from './ticketStyles.ts'

interface StatusBreakdownProps {
  title: string
  tickets: Ticket[]
}

// One proportional bar for the whole pipeline; empty statuses stay in the legend only
export function StatusBreakdown({ title, tickets }: StatusBreakdownProps) {
  const counts = countByStatus(tickets)
  const total = tickets.length

  return (
    <Panel title={title} aside={<span className="text-xs font-semibold text-ink-muted">{total} yêu cầu</span>}>
      <div className="px-4 py-4">
        {total > 0 && (
          <div className="flex h-4 gap-0.5 overflow-hidden rounded-[6px] border-2 border-ink bg-ink" role="img" aria-label={`Phân bổ ${total} yêu cầu theo trạng thái`}>
            {TICKET_STATUSES.filter((status) => counts[status] > 0).map((status) => (
              <span key={status} style={{ flexGrow: counts[status] }} className={`basis-0 ${STATUS_MARK_CLASSES[status]}`} />
            ))}
          </div>
        )}
        <ul className="mt-4 flex flex-wrap gap-2">
          {TICKET_STATUSES.map((status) => (
            <li key={status} className={`flex items-center gap-2 rounded-full border-[1.5px] px-3 py-1 text-xs font-bold ${counts[status] === 0 ? 'border-line-strong text-ink-muted' : 'border-ink text-ink'}`}>
              <span className={`size-2.5 shrink-0 rounded-full ${STATUS_MARK_CLASSES[status]}`} />
              <span>{STATUS_LABELS[status]}</span>
              <span className="text-base font-extrabold leading-none">{counts[status]}</span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  )
}
