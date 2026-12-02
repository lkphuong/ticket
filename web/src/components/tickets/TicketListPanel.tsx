import type { TicketSummary, Viewer } from '../../domain/ticket.ts'
import { isWaitingOnViewer } from '../../lib/ticketInbox.ts'
import { ButtonLink } from '../ui/ButtonLink.tsx'
import { EmptyState } from '../ui/EmptyState.tsx'
import { Panel } from '../ui/Panel.tsx'
import { TicketRow } from './TicketRow.tsx'

interface TicketListPanelProps {
  title: string
  emptyTitle: string
  emptyDescription: string
  tickets: TicketSummary[]
  total: number
  viewer: Viewer
  now: Date
}

const PREVIEW_LIMIT = 6

// A short preview of tickets with a link into the full filtered list
export function TicketListPanel({ title, emptyTitle, emptyDescription, tickets, total, viewer, now }: TicketListPanelProps) {
  const hiddenCount = total - PREVIEW_LIMIT

  return (
    <Panel title={title}>
      {tickets.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-b-[11px]">
          {tickets.slice(0, PREVIEW_LIMIT).map((ticket) => (
            <TicketRow key={ticket.id} ticket={ticket} now={now} waitingOnViewer={isWaitingOnViewer(ticket, viewer)} />
          ))}
        </ul>
      )}
      {hiddenCount > 0 && (
        <div className="flex justify-center border-t border-line px-4 py-3">
          <ButtonLink to="/tickets" variant="secondary" size="sm">
            Xem thêm {hiddenCount} ticket
          </ButtonLink>
        </div>
      )}
    </Panel>
  )
}
