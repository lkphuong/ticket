import { TICKET_PRIORITIES, TICKET_STATUSES } from '@vtdesk/domain'
import { DEFAULT_TICKET_FILTERS } from './ticketFilters.ts'
import type { TicketFilters } from './ticketFilters.ts'
import type { Viewer } from '../domain/ticket.ts'

export type TicketListParams = Record<string, string | number | undefined>

export interface TicketListView {
  viewerId: string
  filters: TicketFilters
  page: number
  limit: number
}

export interface TicketListReturn {
  to: string
  state: TicketListView
}

export function ticketListViewerKey(viewer: Viewer): string {
  return viewer.id ?? viewer.username ?? viewer.name
}

// Filter fields the list API accepts as query parameters, besides paging
const FILTER_KEYS = [
  'scope',
  'query',
  'status',
  'priority',
  'department',
  'fromDepartment',
  'createdFrom',
  'createdTo',
  'due',
  'assignment',
  'assigneeName',
  'sort',
] as const satisfies readonly (keyof TicketFilters)[]

// Sends only filters that differ from their defaults so URLs stay short and the server applies its own defaults
export function toTicketFilterParams(filters: TicketFilters): TicketListParams {
  const params: TicketListParams = {}
  for (const key of FILTER_KEYS) {
    const value = filters[key]
    const isDefault = value === DEFAULT_TICKET_FILTERS[key]
    const text = typeof value === 'string' ? value.trim() : value
    if (!isDefault && text !== undefined && text !== '') params[key] = text
  }
  return params
}

export function toTicketListParams(filters: TicketFilters, page: number, limit: number): TicketListParams {
  return { ...toTicketFilterParams(filters), page, limit }
}


const FILTER_OPTIONS = {
  scope: ['all', 'sent', 'received', 'assigned'],
  status: ['all', ...TICKET_STATUSES],
  priority: ['all', ...TICKET_PRIORITIES],
  due: ['all', 'overdue', 'due_today', 'on_track'],
  assignment: ['all', 'assigned', 'unassigned'],
  sort: ['updated_desc', 'due_asc', 'priority_desc', 'created_desc'],
} as const

export function readTicketListView(search: string, viewerId: string): TicketListView {
  const params = new URLSearchParams(search)
  const filters = { ...DEFAULT_TICKET_FILTERS }
  for (const key of FILTER_KEYS) {
    const value = params.get(key)
    if (value === null) continue
    const options: readonly string[] | undefined = key in FILTER_OPTIONS ? FILTER_OPTIONS[key as keyof typeof FILTER_OPTIONS] : undefined
    if (!options || options.includes(value)) Object.assign(filters, { [key]: value })
  }
  const page = Number(params.get('page'))
  const limit = Number(params.get('limit'))
  return {
    viewerId, filters,
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    limit: [10, 20, 50].includes(limit) ? limit : 20,
  }
}

export function writeTicketListSearch({ filters, page, limit }: TicketListView): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(toTicketFilterParams(filters))) {
    params.set(key, String(value))
  }
  if (filters.query) params.set('query', filters.query)
  if (page !== 1) params.set('page', String(page))
  if (limit !== 20) params.set('limit', String(limit))
  return params.size ? `?${params}` : ''
}
