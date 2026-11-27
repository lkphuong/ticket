import { belongsToDepartment } from './ticketDepartments.ts'
import type { Ticket, Viewer } from './ticket.ts'

function isInvolved(ticket: Ticket, viewer: Viewer): boolean {
  return ticket.requesterName === viewer.name || ticket.assigneeName === viewer.name
}

function isDepartmentTicket(ticket: Ticket, viewer: Viewer): boolean {
  return belongsToDepartment(viewer, ticket.fromDepartment) || belongsToDepartment(viewer, ticket.toDepartment)
}

// Staff see tickets they raised or handle; heads add every ticket sent or received by their department; admins view all
export function canViewTicket(ticket: Ticket, viewer: Viewer): boolean {
  if (viewer.isExecutive || viewer.isAdmin || viewer.role === 'admin') return true
  if (isInvolved(ticket, viewer)) return true
  return viewer.isDepartmentHead && isDepartmentTicket(ticket, viewer)
}

export function filterVisibleTickets(tickets: Ticket[], viewer: Viewer): Ticket[] {
  return tickets.filter((ticket) => canViewTicket(ticket, viewer))
}
