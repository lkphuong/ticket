import { describe, expect, it } from 'vitest'
import type { Ticket } from '../domain/ticket.ts'
import { ALL_PERIOD, NO_PERIOD, describePeriod, filterTicketsByPeriod, listTicketYears } from './dashboardPeriod.ts'

function makeTicket(id: string, createdAt: string): Ticket {
  return {
    id,
    code: id,
    title: 'Test',
    description: '',
    priority: 'medium',
    status: 'open',
    requesterName: 'An',
    fromDepartment: 'Nhân sự',
    toDepartment: 'Kế toán',
    attachments: [],
    createdAt,
    updatedAt: createdAt,
    comments: [],
  }
}

const tickets = [
  makeTicket('A', '2025-12-15T10:00:00'),
  makeTicket('B', '2026-06-10T10:00:00'),
  makeTicket('C', '2026-07-02T10:00:00'),
]

describe('filterTicketsByPeriod', () => {
  it('should_return_every_ticket_when_no_period_is_selected', () => {
    expect(filterTicketsByPeriod(tickets, NO_PERIOD)).toHaveLength(3)
  })

  it('should_keep_tickets_of_the_year_when_month_is_not_selected', () => {
    const result = filterTicketsByPeriod(tickets, { year: '2026', month: ALL_PERIOD })
    expect(result.map((ticket) => ticket.id)).toEqual(['B', 'C'])
  })

  it('should_keep_tickets_of_the_month_when_year_and_month_are_selected', () => {
    const result = filterTicketsByPeriod(tickets, { year: '2026', month: '6' })
    expect(result.map((ticket) => ticket.id)).toEqual(['B'])
  })

  it('should_exclude_tickets_with_an_unreadable_creation_date_when_a_period_is_selected', () => {
    const result = filterTicketsByPeriod([makeTicket('X', 'not a date')], { year: '2026', month: ALL_PERIOD })
    expect(result).toEqual([])
  })
})

describe('listTicketYears', () => {
  it('should_list_years_newest_first_and_include_the_current_year', () => {
    expect(listTicketYears(tickets, new Date('2027-01-05T00:00:00'))).toEqual(['2027', '2026', '2025'])
  })
})

describe('describePeriod', () => {
  it('should_return_empty_text_when_no_period_is_selected', () => {
    expect(describePeriod(NO_PERIOD)).toBe('')
  })

  it('should_name_the_month_and_year_when_both_are_selected', () => {
    expect(describePeriod({ year: '2026', month: '6' })).toBe('Tháng 6/2026')
  })

  it('should_name_the_year_only_when_month_is_not_selected', () => {
    expect(describePeriod({ year: '2026', month: ALL_PERIOD })).toBe('Năm 2026')
  })
})
