import { Controller, useForm } from 'react-hook-form'
import { useMemo } from 'react'
import type { Department } from '../../domain/ticket.ts'
import { ALL_PERIOD, MONTHS_IN_YEAR } from '../../lib/dashboardPeriod.ts'
import type { DashboardFilterState } from '../../lib/dashboardFilters.ts'
import { ALL_DEPARTMENTS } from '../../lib/departmentSummary.ts'
import { DepartmentTile } from '../ui/DepartmentLabel.tsx'
import { Select } from '../ui/Select.tsx'

const MONTH_OPTIONS = [
  { value: ALL_PERIOD, label: 'Cả năm' },
  ...Array.from({ length: MONTHS_IN_YEAR }, (_, index) => ({ value: String(index + 1), label: `Tháng ${index + 1}` })),
]

interface DashboardFiltersProps {
  filters: DashboardFilterState
  departments: readonly Department[]
  years: readonly string[]
  onChange: (change: Partial<DashboardFilterState>) => void
}

// Department, year and month selectors; the month only appears once a year is chosen because a month alone is ambiguous
export function DashboardFilters({ filters, departments, years, onChange }: DashboardFiltersProps) {
  const { control } = useForm<DashboardFilterState>({ values: filters })
  const departmentOptions = useMemo(
    () => [
      { value: ALL_DEPARTMENTS, label: 'Tất cả phòng ban' },
      ...departments.map((department) => ({ value: department as string, label: department, leading: <DepartmentTile department={department} /> })),
    ],
    [departments],
  )
  const yearOptions = useMemo(
    () => [{ value: ALL_PERIOD, label: 'Mọi năm' }, ...years.map((year) => ({ value: year, label: `Năm ${year}` }))],
    [years],
  )

  return (
    <div className="flex flex-wrap items-center gap-2">
      {departments.length > 1 && (
        <div className="w-52">
          <Controller name="department" control={control} render={({ field }) => (
            <Select ariaLabel="Lọc theo phòng ban" value={field.value} options={departmentOptions} onChange={(department) => { field.onChange(department); onChange({ department }) }} />
          )} />
        </div>
      )}
      <div className="w-36">
        <Controller name="year" control={control} render={({ field }) => (
          <Select ariaLabel="Lọc theo năm" value={field.value} options={yearOptions} onChange={(year) => { field.onChange(year); onChange({ year }) }} />
        )} />
      </div>
      {filters.year !== ALL_PERIOD && (
        <div className="w-36">
          <Controller name="month" control={control} render={({ field }) => (
            <Select ariaLabel="Lọc theo tháng" value={field.value} options={MONTH_OPTIONS} onChange={(month) => { field.onChange(month); onChange({ month }) }} />
          )} />
        </div>
      )}
    </div>
  )
}
