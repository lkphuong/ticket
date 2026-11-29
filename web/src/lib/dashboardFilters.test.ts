import { describe, expect, it } from 'vitest'
import { DEFAULT_DASHBOARD_FILTERS, parseDashboardFilters, serializeDashboardFilters } from './dashboardFilters.ts'

describe('parseDashboardFilters', () => {
  it('should_return_defaults_when_url_has_no_parameters', () => {
    expect(parseDashboardFilters(new URLSearchParams(''))).toEqual(DEFAULT_DASHBOARD_FILTERS)
  })

  it('should_read_department_year_and_month_when_all_are_present', () => {
    const filters = parseDashboardFilters(new URLSearchParams('department=Kế toán&year=2026&month=6'))
    expect(filters).toEqual({ department: 'Kế toán', year: '2026', month: '6' })
  })

  it('should_ignore_month_when_year_is_missing', () => {
    expect(parseDashboardFilters(new URLSearchParams('month=6')).month).toBe('all')
  })

  it('should_ignore_year_and_month_when_values_are_malformed', () => {
    const filters = parseDashboardFilters(new URLSearchParams('year=abc&month=99'))
    expect(filters.year).toBe('all')
    expect(filters.month).toBe('all')
  })

  it('should_ignore_month_when_it_is_outside_one_to_twelve', () => {
    expect(parseDashboardFilters(new URLSearchParams('year=2026&month=13')).month).toBe('all')
  })
})

describe('serializeDashboardFilters', () => {
  it('should_produce_an_empty_query_when_every_filter_is_default', () => {
    expect(serializeDashboardFilters(DEFAULT_DASHBOARD_FILTERS).toString()).toBe('')
  })

  it('should_round_trip_through_parse_when_every_filter_is_set', () => {
    const filters = { department: 'Marketing', year: '2026', month: '3' }
    expect(parseDashboardFilters(serializeDashboardFilters(filters))).toEqual(filters)
  })

  it('should_drop_month_when_year_is_not_selected', () => {
    const params = serializeDashboardFilters({ department: 'all', year: 'all', month: '5' })
    expect(params.toString()).toBe('')
  })
})
