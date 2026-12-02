import { belongsToDepartment } from './ticketDepartments.ts'
import type { Ticket, TicketSummary, Viewer } from './ticket.ts'

export function isRequester(ticket: TicketSummary, viewer: Pick<Viewer, 'id' | 'name'>): boolean {
  return ticket.requesterId ? ticket.requesterId === viewer.id : ticket.requesterName === viewer.name
}

export function isAssignee(ticket: TicketSummary, viewer: Pick<Viewer, 'id' | 'name'>): boolean {
  return ticket.assigneeId ? ticket.assigneeId === viewer.id : ticket.assigneeName === viewer.name
}

function isInvolved(ticket: TicketSummary, viewer: Viewer): boolean {
  return isRequester(ticket, viewer) || isAssignee(ticket, viewer)
}

function isDepartmentTicket(ticket: TicketSummary, viewer: Viewer): boolean {
  return belongsToDepartment(viewer, ticket.fromDepartment) || belongsToDepartment(viewer, ticket.toDepartment)
}

// Staff see tickets they raised or handle; heads add every ticket sent or received by their department; admins view all
export function canViewTicket(ticket: TicketSummary, viewer: Viewer): boolean {
  if (viewer.isExecutive || viewer.isAdmin || viewer.role === 'admin') return true
  if (isInvolved(ticket, viewer)) return true
  return viewer.isDepartmentHead && isDepartmentTicket(ticket, viewer)
}

export function filterVisibleTickets(tickets: Ticket[], viewer: Viewer): Ticket[] {
  return tickets.filter((ticket) => canViewTicket(ticket, viewer))
}
