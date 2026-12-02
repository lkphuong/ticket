import { Link } from 'react-router-dom'
import { isActiveTicket } from '../../domain/ticket.ts'
import type { TicketSummary } from '../../domain/ticket.ts'
import type { TicketListReturn } from '../../lib/ticketListQuery.ts'
import { calculateTicketSla } from '../../lib/ticketSla.ts'
import { Icon } from '../ui/Icon.tsx'
import { DueLeaf } from './DueLeaf.tsx'
import { MineBadge } from './MineBadge.tsx'
import { PriorityBadge } from './PriorityBadge.tsx'
import { StatusBadge } from './StatusBadge.tsx'

interface TicketRowProps {
  ticket: TicketSummary
  now: Date
  waitingOnViewer: boolean
  returnToList?: TicketListReturn
}

// Fixed three-column grid: due leaf, ticket identity, then status. Below the sm breakpoint the status drops under the title instead of wrapping unpredictably
const ROW_GRID_CLASSES =
  'grid grid-cols-[3rem_minmax(0,1fr)] items-start gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[3rem_minmax(0,1fr)_auto]'

function AssigneeLine({ ticket }: { ticket: TicketSummary }) {
  if (!ticket.assigneeName) {
    if (!isActiveTicket(ticket)) return null
    return <span className="rounded border border-ochre-500/30 bg-ochre-100 px-1.5 py-0.5 text-[11px] font-semibold text-ochre-800">Chờ phân công</span>
  }
  return (
    <span className="truncate">
      Xử lý: <strong className="text-ink">{ticket.assigneeName}</strong>
    </span>
  )
}

export function TicketRow({ ticket, now, waitingOnViewer, returnToList }: TicketRowProps) {
  const sla = calculateTicketSla(ticket, now)

  return (
    <li>
      <Link
        to={`/tickets/${ticket.id}`}
        state={returnToList}
        className={`${ROW_GRID_CLASSES} transition-[background-color,transform] hover:translate-x-0.5 hover:bg-accent-100 ${
          waitingOnViewer ? 'bg-mine-100/40' : ''
        }`}
      >
        <span className="row-span-2 sm:row-span-1">
          <DueLeaf dueDate={ticket.dueDate} urgency={sla.urgency} />
        </span>

        <span className="flex min-w-0 flex-col gap-1">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-ink-muted">
            <span className="shrink-0 font-bold tracking-wider">{ticket.code}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="flex min-w-0 basis-full items-center gap-1 sm:basis-auto" title={`${ticket.fromDepartment} gửi đến ${ticket.toDepartment}`}>
              <span className="truncate">{ticket.fromDepartment}</span>
              <Icon name="chevronRight" className="size-2.5 shrink-0" />
              <span className="truncate">{ticket.toDepartment}</span>
            </span>
          </span>
          <span className="line-clamp-2 font-semibold leading-snug text-ink">{ticket.title}</span>
          <span className="flex min-w-0 items-center gap-3 text-xs font-medium text-ink-muted">
            <AssigneeLine ticket={ticket} />
            {ticket.rating !== undefined && <span className="shrink-0 font-bold text-moss-700">Đánh giá {ticket.rating}/5</span>}
            {waitingOnViewer && <MineBadge />}
          </span>
        </span>

        <span className="col-start-2 flex flex-wrap items-center gap-1.5 sm:col-start-3 sm:flex-col sm:items-end">
          <span className="flex flex-wrap items-center gap-1.5 sm:justify-end">
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
          </span>
          <span className={`w-fit rounded px-1.5 py-0.5 text-[11px] ${sla.toneClass}`}>{sla.label}</span>
        </span>
      </Link>
    </li>
  )
}
