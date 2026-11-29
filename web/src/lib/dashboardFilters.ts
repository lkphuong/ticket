import { ALL_DEPARTMENTS } from './departmentSummary.ts'
import type { DepartmentSelection } from './departmentSummary.ts'
import { ALL_PERIOD, MONTHS_IN_YEAR } from './dashboardPeriod.ts'

const DEPARTMENT_PARAM = 'department'
const YEAR_PARAM = 'year'
const MONTH_PARAM = 'month'
const YEAR_PATTERN = /^\d{4}$/

export interface DashboardFilterState {
  department: DepartmentSelection
  year: string
  month: string
}

export const DEFAULT_DASHBOARD_FILTERS: DashboardFilterState = {
  department: ALL_DEPARTMENTS,
  year: ALL_PERIOD,
  month: ALL_PERIOD,
}

function parseMonth(raw: string | null): string {
  const month = Number.parseInt(raw ?? '', 10)
  return month >= 1 && month <= MONTHS_IN_YEAR ? String(month) : ALL_PERIOD
}

// Reads the dashboard filters from URL parameters, ignoring malformed values and a month without a year
export function parseDashboardFilters(params: URLSearchParams): DashboardFilterState {
  const rawYear = params.get(YEAR_PARAM) ?? ''
  const year = YEAR_PATTERN.test(rawYear) ? rawYear : ALL_PERIOD
  return {
    department: params.get(DEPARTMENT_PARAM) || ALL_DEPARTMENTS,
    year,
    month: year === ALL_PERIOD ? ALL_PERIOD : parseMonth(params.get(MONTH_PARAM)),
  }
}

// Writes only the filters that differ from their defaults so a clean dashboard keeps a clean URL
export function serializeDashboardFilters(filters: DashboardFilterState): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.department !== ALL_DEPARTMENTS) params.set(DEPARTMENT_PARAM, filters.department)
  if (filters.year !== ALL_PERIOD) {
    params.set(YEAR_PARAM, filters.year)
    if (filters.month !== ALL_PERIOD) params.set(MONTH_PARAM, filters.month)
  }
  return params
}
