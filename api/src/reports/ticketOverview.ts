import {
  DEFAULT_TICKET_FILTERS, belongsToDepartment, buildDashboardKpis, buildInbox,
  countByStatus, isActiveTicket, isTicketOverdue,
} from '@vtdesk/domain'
import type { TicketOverview, TicketSummary, Viewer } from '@vtdesk/domain'
import { parsePageRequest } from '../http/pagination.ts'
import type { ITicketRepository } from '../repositories/interfaces.ts'

const PREVIEW_LIMIT = 6
const INBOX_PAGE_SIZE = 20

function dateFormatter(raw: unknown): Intl.DateTimeFormat {
  const timeZone = typeof raw === 'string' ? raw : 'UTC'
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: 'numeric' })
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: 'numeric' })
  }
}

function periodOf(date: Date, formatter: Intl.DateTimeFormat) {
  const parts = formatter.formatToParts(date)
  return {
    year: parts.find(({ type }) => type === 'year')?.value,
    month: Number(parts.find(({ type }) => type === 'month')?.value),
  }
}

function preview(tickets: TicketSummary[]) {
  return { tickets: tickets.slice(0, PREVIEW_LIMIT), total: tickets.length }
}

export async function getTicketOverview(tickets: ITicketRepository, viewer: Viewer, query: Record<string, unknown>, now: Date): Promise<TicketOverview> {
  const visible = await tickets.findSummaries({ viewer, filters: DEFAULT_TICKET_FILTERS, now }, { sorted: true })
  const formatter = dateFormatter(query.timeZone)
  const year = typeof query.year === 'string' && /^\d{4}$/.test(query.year) ? query.year : undefined
  const month = Number(query.month)
  const years = new Set([periodOf(now, formatter).year ?? String(now.getUTCFullYear())])
  const selected = visible.filter(({ createdAt }) => {
    const date = new Date(createdAt)
    if (!Number.isFinite(date.getTime())) return !year
    const period = periodOf(date, formatter)
    if (period.year) years.add(period.year)
    return !year || (period.year === year && (!(month >= 1 && month <= 12) || period.month === month))
  })
  const department = viewer.departments.find((name) => name === query.department)
  const scopedViewer = department ? { ...viewer, departments: [department] } : viewer
  const membersDepartment = selected.filter(({ toDepartment }) => belongsToDepartment(scopedViewer, toDepartment))
  const active = selected.filter(isActiveTicket)
  const inbox = buildInbox(selected, scopedViewer).map((group) => {
    const { page: requestedPage } = parsePageRequest({ page: query[group.reason] })
    const total = group.tickets.length
    const page = Math.min(requestedPage, Math.ceil(total / INBOX_PAGE_SIZE))
    return { ...group, total, page, pageSize: INBOX_PAGE_SIZE, tickets: group.tickets.slice((page - 1) * INBOX_PAGE_SIZE, page * INBOX_PAGE_SIZE) }
  })

  return {
    years: [...years].sort((a, b) => Number(b) - Number(a)),
    waitingCount: buildInbox(visible, viewer).reduce((sum, group) => sum + group.tickets.length, 0),
    kpis: buildDashboardKpis(viewer.isDepartmentHead ? 'head' : 'member', selected, scopedViewer, now),
    statusCounts: countByStatus(membersDepartment),
    inbox,
    active: preview(active),
    departmentQueue: preview(membersDepartment.filter(isActiveTicket)),
    overdue: preview((viewer.isDepartmentHead ? membersDepartment : selected).filter((ticket) => isTicketOverdue(ticket, now))),
  }
}
