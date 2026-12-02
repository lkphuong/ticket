import { isAssignee, isRequester } from './ticketVisibility.ts'
import { isActiveTicket } from './ticket.ts'
import { belongsToDepartment } from './ticketDepartments.ts'
import type { TicketSummary, Viewer } from './ticket.ts'

export type InboxReason = 'assign' | 'work' | 'reply' | 'confirm' | 'approve'

export interface InboxGroup {
  reason: InboxReason
  label: string
  tickets: TicketSummary[]
}

const INBOX_RULES: { reason: InboxReason; label: string; matches: (ticket: TicketSummary, viewer: Viewer) => boolean }[] = [
  {
    reason: 'confirm',
    label: 'Xác nhận kết quả',
    matches: (ticket, viewer) => isRequester(ticket, viewer) && ticket.status === 'resolved',
  },
  {
    reason: 'approve',
    label: 'Duyệt nghiệm thu',
    matches: (ticket, viewer) =>
      viewer.isDepartmentHead && belongsToDepartment(viewer, ticket.fromDepartment) && ticket.status === 'pending_approval',
  },
  {
    reason: 'reply',
    label: 'Cần bạn phản hồi',
    matches: (ticket, viewer) => isRequester(ticket, viewer) && ticket.status === 'waiting',
  },
  {
    reason: 'assign',
    label: 'Chờ phân công',
    matches: (ticket, viewer) =>
      viewer.isDepartmentHead && belongsToDepartment(viewer, ticket.toDepartment) && ticket.status === 'open' && !ticket.assigneeName,
  },
  {
    reason: 'work',
    label: 'Đang giao cho bạn',
    matches: (ticket, viewer) => isAssignee(ticket, viewer) && isActiveTicket(ticket) && ticket.status !== 'waiting',
  },
]

// Groups the tickets that currently wait on the viewer, skipping empty groups
export function buildInbox(tickets: TicketSummary[], viewer: Viewer): InboxGroup[] {
  return INBOX_RULES.map((rule) => ({
    reason: rule.reason,
    label: rule.label,
    tickets: tickets.filter((ticket) => rule.matches(ticket, viewer)),
  })).filter((group) => group.tickets.length > 0)
}

export function isWaitingOnViewer(ticket: TicketSummary, viewer: Viewer): boolean {
  return INBOX_RULES.some((rule) => rule.matches(ticket, viewer))
}
