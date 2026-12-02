import { describe, expect, it } from 'vitest'
import { DEFAULT_TICKET_FILTERS } from './ticketFilters.ts'
import { readTicketListView, writeTicketListSearch, toTicketFilterParams, toTicketListParams } from './ticketListQuery.ts'

describe('ticket list query', () => {
  it('should_send_only_paging_when_filters_are_default', () => {
    expect(toTicketListParams(DEFAULT_TICKET_FILTERS, 1, 20)).toEqual({ page: 1, limit: 20 })
  })

  it('should_include_changed_filters_and_trim_the_search_text', () => {
    const params = toTicketFilterParams({ ...DEFAULT_TICKET_FILTERS, query: '  mạng  ', status: 'open', priority: 'urgent' })

    expect(params).toEqual({ query: 'mạng', status: 'open', priority: 'urgent' })
  })

  it('should_drop_blank_search_text_when_only_whitespace_is_typed', () => {
    expect(toTicketFilterParams({ ...DEFAULT_TICKET_FILTERS, query: '   ' })).toEqual({})
  })
})


it('round trips shared list URLs with paging and keeps spaces in the search field', () => {
  const input = readTicketListView('?scope=assigned&query=Ki%E1%BB%83m+th%E1%BB%AD+&page=3&limit=50', 'viewer')
  expect(input.filters.query).toBe('Kiểm thử ')
  expect(input.filters.scope).toBe('assigned')
  expect(input.page).toBe(3)
  expect(input.limit).toBe(50)
  expect(readTicketListView(writeTicketListSearch(input), 'viewer')).toEqual(input)
  expect(readTicketListView('?priority=invalid&page=-1', 'viewer').filters.priority).toBe('all')
})
