import type { Ticket } from '../domain/ticket.ts'

export const ALL_PERIOD = 'all'
export const MONTHS_IN_YEAR = 12

// Year and month are kept as text so they can travel through URL parameters unchanged
export interface PeriodSelection {
  year: string
  month: string
}

export const NO_PERIOD: PeriodSelection = { year: ALL_PERIOD, month: ALL_PERIOD }

export function isPeriodActive(period: PeriodSelection): boolean {
  return period.year !== ALL_PERIOD
}

// Years that have at least one ticket, newest first, always including the current year so a quiet year stays selectable
export function listTicketYears(tickets: readonly Ticket[], now: Date): string[] {
  const years = new Set<number>([now.getFullYear()])
  for (const ticket of tickets) {
    const created = new Date(ticket.createdAt)
    if (!Number.isNaN(created.getTime())) years.add(created.getFullYear())
  }
  return [...years].sort((a, b) => b - a).map(String)
}

// Keeps tickets created in the chosen year, and in the chosen month when one is set
export function filterTicketsByPeriod(tickets: Ticket[], period: PeriodSelection): Ticket[] {
  if (!isPeriodActive(period)) return tickets
  return tickets.filter((ticket) => {
    const created = new Date(ticket.createdAt)
    if (Number.isNaN(created.getTime())) return false
    if (String(created.getFullYear()) !== period.year) return false
    return period.month === ALL_PERIOD || String(created.getMonth() + 1) === period.month
  })
}

export function describePeriod(period: PeriodSelection): string {
  if (!isPeriodActive(period)) return ''
  return period.month === ALL_PERIOD ? `Năm ${period.year}` : `Tháng ${period.month}/${period.year}`
}
