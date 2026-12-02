import { Controller, useForm } from 'react-hook-form'
import { useMemo, useState } from 'react'
import { SakugaTextField } from '../sakuga/SakugaTextField.tsx'
import { SakugaTabs } from '../sakuga/SakugaTabs.tsx'
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from '../../domain/ticket.ts'
import type { Department, TicketPriority, TicketStatus } from '../../domain/ticket.ts'
import { useDepartmentDirectory } from '../../state/useDepartmentDirectory.ts'
import { useMemberDirectory } from '../../state/useMemberDirectory.ts'
import { formatDate } from '../../lib/formatDate.ts'
import { DEFAULT_TICKET_FILTERS } from '../../lib/ticketFilters.ts'
import type {
  AssignmentFilter,
  DueFilter,
  TicketFilters as TicketFiltersState,
  TicketScope,
  TicketSort,
} from '../../lib/ticketFilters.ts'
import { Button } from '../ui/Button.tsx'
import { CONTROL_CLASS } from '../ui/controlStyles.ts'
import { DatePicker } from '../ui/DatePicker.tsx'
import { DepartmentTile } from '../ui/DepartmentLabel.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Select } from '../ui/Select.tsx'

const SCOPE_OPTIONS: { value: TicketScope; label: string }[] = [
  { value: 'all', label: 'Tất cả yêu cầu' },
  { value: 'received', label: 'Gửi đến phòng tôi' },
  { value: 'sent', label: 'Tôi đã gửi' },
  { value: 'assigned', label: 'Giao cho tôi xử lý' },
]

const STATUS_OPTIONS = [
  { value: 'all' as const, label: 'Mọi trạng thái' },
  ...TICKET_STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
]

const PRIORITY_OPTIONS = [
  { value: 'all' as const, label: 'Mọi mức ưu tiên' },
  ...TICKET_PRIORITIES.map((priority) => ({ value: priority, label: PRIORITY_LABELS[priority] })),
]

function buildDepartmentOptions(allLabel: string, departments: readonly Department[]) {
  return [
    { value: 'all' as const, label: allLabel },
    ...departments.map((department) => ({
      value: department,
      label: department,
      leading: <DepartmentTile department={department} />,
    })),
  ]
}

const DUE_OPTIONS: { value: DueFilter; label: string }[] = [
  { value: 'all', label: 'Mọi thời hạn' },
  { value: 'overdue', label: 'Quá hạn xử lý' },
  { value: 'due_today', label: 'Hết hạn hôm nay' },
  { value: 'on_track', label: 'Còn trong hạn' },
]

const ANY_ASSIGNEE_VALUE = ''

const ASSIGNMENT_OPTIONS: { value: AssignmentFilter; label: string }[] = [
  { value: 'all', label: 'Mọi phân công' },
  { value: 'unassigned', label: 'Chưa phân công' },
  { value: 'assigned', label: 'Đã có người xử lý' },
]

const SORT_OPTIONS: { value: TicketSort; label: string }[] = [
  { value: 'updated_desc', label: 'Mới cập nhật gần nhất' },
  { value: 'due_asc', label: 'Sắp hết hạn xử lý trước' },
  { value: 'priority_desc', label: 'Mức ưu tiên cao nhất' },
  { value: 'created_desc', label: 'Ngày tạo mới nhất' },
]

interface TicketFiltersProps {
  filters: TicketFiltersState
  onChange: (next: TicketFiltersState) => void
  onReset: () => void
  onExportCsv: () => void
  exportDisabled: boolean
  isExporting: boolean
}

interface ActiveChip {
  key: keyof TicketFiltersState
  label: string
  // Fields restored to defaults when the chip is dismissed
  reset: Partial<TicketFiltersState>
}

const FIELD_LABEL_CLASS = 'mb-1 block text-xs font-semibold text-ink-muted'

function labelOf<Value extends string>(options: { value: Value; label: string }[], value: Value): string {
  return options.find((option) => option.value === value)?.label ?? value
}

// Lists every filter that differs from its default so the viewer can see and remove it at a glance
function describeActiveFilters(filters: TicketFiltersState): ActiveChip[] {
  const chips: ActiveChip[] = []
  const defaults = DEFAULT_TICKET_FILTERS
  const query = filters.query.trim()
  if (query) chips.push({ key: 'query', label: `Từ khóa: ${query}`, reset: { query: '' } })
  if (filters.status !== defaults.status) {
    chips.push({ key: 'status', label: STATUS_LABELS[filters.status as TicketStatus], reset: { status: 'all' } })
  }
  if (filters.priority !== defaults.priority) {
    chips.push({ key: 'priority', label: `Ưu tiên ${PRIORITY_LABELS[filters.priority as TicketPriority].toLowerCase()}`, reset: { priority: 'all' } })
  }
  if (filters.fromDepartment !== defaults.fromDepartment) {
    chips.push({ key: 'fromDepartment', label: `Gửi từ ${filters.fromDepartment}`, reset: { fromDepartment: 'all' } })
  }
  if (filters.department !== defaults.department) {
    chips.push({ key: 'department', label: `Gửi đến ${filters.department}`, reset: { department: 'all' } })
  }
  if (filters.createdFrom) {
    chips.push({ key: 'createdFrom', label: `Tạo từ ${formatDate(filters.createdFrom)}`, reset: { createdFrom: '' } })
  }
  if (filters.createdTo) {
    chips.push({ key: 'createdTo', label: `Tạo đến ${formatDate(filters.createdTo)}`, reset: { createdTo: '' } })
  }
  if (filters.due !== defaults.due) {
    chips.push({ key: 'due', label: labelOf(DUE_OPTIONS, filters.due ?? 'all'), reset: { due: 'all' } })
  }
  if (filters.assignment !== defaults.assignment) {
    chips.push({ key: 'assignment', label: labelOf(ASSIGNMENT_OPTIONS, filters.assignment ?? 'all'), reset: { assignment: 'all' } })
  }
  if (filters.assigneeName) {
    chips.push({ key: 'assigneeName', label: `Xử lý: ${filters.assigneeName}`, reset: { assigneeName: '' } })
  }
  return chips
}

export function TicketFilters({ filters, onChange, onReset, onExportCsv, exportDisabled, isExporting }: TicketFiltersProps) {
  const { control, setValue, getValues } = useForm<TicketFiltersState>({ values: filters })
  const chips = describeActiveFilters(filters)
  const advancedCount = chips.filter((chip) => chip.key !== 'query').length
  const [advancedOpen, setAdvancedOpen] = useState(advancedCount > 0)
  const { members, error: membersError, refetch: refetchMembers } = useMemberDirectory(advancedOpen)
  const assigneeOptions = [
    { value: ANY_ASSIGNEE_VALUE, label: 'Mọi người xử lý' },
    ...[...new Set(members.map((member) => member.name))].map((name) => ({ value: name, label: name })),
  ]
  const { departments, error: departmentsError, refetch: refetchDepartments } = useDepartmentDirectory(advancedOpen)
  const toDepartmentOptions = useMemo(() => buildDepartmentOptions('Mọi phòng ban tiếp nhận', departments), [departments])
  const fromDepartmentOptions = useMemo(() => buildDepartmentOptions('Mọi phòng ban gửi', departments), [departments])

  function update<Key extends keyof TicketFiltersState>(key: Key, value: TicketFiltersState[Key]) {
    setValue<keyof TicketFiltersState>(key, value)
    onChange(getValues())
  }

  const scopeButtons = (
    <div role="group" aria-label="Phạm vi yêu cầu" className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
      {SCOPE_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={filters.scope === option.value}
          onClick={() => update('scope', option.value)}
          className="min-h-10 rounded-[10px] border border-line-strong bg-surface px-2 py-1.5 text-sm font-semibold text-ink hover:border-accent-600 aria-pressed:border-accent-600 aria-pressed:bg-accent-100 aria-pressed:text-accent-800"
        >
          {option.label}
        </button>
      ))}
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="w-full lg:hidden">{scopeButtons}</div>
        <div className="hidden min-w-0 max-w-full lg:block">
          <SakugaTabs
            label="Phạm vi yêu cầu"
            options={SCOPE_OPTIONS}
            value={filters.scope}
            onChange={(scope) => update('scope', scope as TicketScope)}
            fallback={scopeButtons}
          />
        </div>
        <Button variant="secondary" size="sm" disabled={exportDisabled} onClick={onExportCsv}>
          <Icon name="download" className="size-3.5" />
          {isExporting ? 'Đang xuất CSV…' : 'Xuất CSV'}
        </Button>
      </div>

      <div className="grid items-center gap-2.5 sm:grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_auto_14rem]">
        <div className="min-w-0 sm:col-span-2 lg:col-span-1">
        <Controller name="query" control={control} render={({ field }) => (
          <SakugaTextField
            label="Tìm yêu cầu"
            type="search"
            name="query"
            placeholder="Tìm mã, tiêu đề, người gửi..."
            value={field.value}
            onChange={(query) => update('query', query)}
            fallback={
              <input
                type="search"
                aria-label="Tìm theo mã, tiêu đề, người gửi, người xử lý, phòng ban hoặc nội dung"
                placeholder="Tìm mã, tiêu đề, người gửi, người xử lý, phòng ban, nội dung..."
                value={field.value}
                onChange={(event) => update('query', event.target.value)}
                className={CONTROL_CLASS}
              />
            }
          />
        )} />
        </div>
        <Button
          variant="secondary"
          aria-expanded={advancedOpen}
          aria-controls="advanced-filters"
          onClick={() => setAdvancedOpen((open) => !open)}
        >
          Bộ lọc nâng cao{advancedCount > 0 ? ` (${advancedCount})` : ''}
        </Button>
        <Controller name="sort" control={control} render={({ field }) => (
          <Select
            ariaLabel="Sắp xếp danh sách"
            value={field.value ?? 'updated_desc'}
            options={SORT_OPTIONS}
            onChange={(value) => update('sort', value)}
          />
        )} />
      </div>

      <div id="advanced-filters" hidden={!advancedOpen}>
        {advancedOpen && (membersError || departmentsError) && (
          <Button variant="secondary" size="sm" onClick={() => {
            if (membersError) void refetchMembers()
            if (departmentsError) void refetchDepartments()
          }}>Thử tải lại danh sách bộ lọc</Button>
        )}
        {advancedOpen && (
          <div className="grid gap-3 rounded-[12px] border border-line-strong bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <span className={FIELD_LABEL_CLASS}>Trạng thái</span>
              <Controller name="status" control={control} render={({ field }) => (
                <Select ariaLabel="Lọc theo trạng thái" value={field.value} options={STATUS_OPTIONS} onChange={(value) => update('status', value)} />
              )} />
            </div>
            <div>
              <span className={FIELD_LABEL_CLASS}>Mức ưu tiên</span>
              <Controller name="priority" control={control} render={({ field }) => (
                <Select ariaLabel="Lọc theo mức ưu tiên" value={field.value} options={PRIORITY_OPTIONS} onChange={(value) => update('priority', value)} />
              )} />
            </div>
            <div>
              <span className={FIELD_LABEL_CLASS}>Phòng ban gửi</span>
              <Controller name="fromDepartment" control={control} render={({ field }) => (
                <Select ariaLabel="Lọc theo phòng ban gửi" value={field.value ?? 'all'} options={fromDepartmentOptions} onChange={(value) => update('fromDepartment', value)} />
              )} />
            </div>
            <div>
              <span className={FIELD_LABEL_CLASS}>Phòng ban tiếp nhận</span>
              <Controller name="department" control={control} render={({ field }) => (
                <Select ariaLabel="Lọc theo phòng ban xử lý" value={field.value} options={toDepartmentOptions} onChange={(value) => update('department', value)} />
              )} />
            </div>
            <div>
              <span className={FIELD_LABEL_CLASS}>Thời hạn SLA</span>
              <Controller name="due" control={control} render={({ field }) => (
                <Select ariaLabel="Lọc theo thời hạn SLA" value={field.value ?? 'all'} options={DUE_OPTIONS} onChange={(value) => update('due', value)} />
              )} />
            </div>
            <div>
              <span className={FIELD_LABEL_CLASS}>Tình trạng phân công</span>
              <Controller name="assignment" control={control} render={({ field }) => (
                <Select ariaLabel="Lọc theo tình trạng phân công" value={field.value ?? 'all'} options={ASSIGNMENT_OPTIONS} onChange={(value) => update('assignment', value)} />
              )} />
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <span className={FIELD_LABEL_CLASS}>Người xử lý</span>
              <Controller name="assigneeName" control={control} render={({ field }) => (
                <Select ariaLabel="Lọc theo người xử lý" value={field.value ?? ANY_ASSIGNEE_VALUE} options={assigneeOptions} onChange={(value) => update('assigneeName', value)} />
              )} />
            </div>
            <div>
              <label htmlFor="ticket-created-from" className={FIELD_LABEL_CLASS}>Tạo từ ngày</label>
              <Controller name="createdFrom" control={control} render={({ field }) => (
                <DatePicker
                  id="ticket-created-from"
                  value={field.value ?? ''}
                  max={filters.createdTo || undefined}
                  onChange={(value) => update('createdFrom', value)}
                />
              )} />
            </div>
            <div>
              <label htmlFor="ticket-created-to" className={FIELD_LABEL_CLASS}>Tạo đến ngày</label>
              <Controller name="createdTo" control={control} render={({ field }) => (
                <DatePicker
                  id="ticket-created-to"
                  value={field.value ?? ''}
                  min={filters.createdFrom || undefined}
                  onChange={(value) => update('createdTo', value)}
                  align="end"
                />
              )} />
            </div>
          </div>
        )}
      </div>

      {chips.length > 0 && (
        <ul aria-label="Bộ lọc đang áp dụng" className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <li key={chip.key} className="min-w-0 max-w-full">
              <button
                type="button"
                onClick={() => onChange({ ...filters, ...chip.reset })}
                aria-label={`Bỏ bộ lọc ${chip.label}`}
                className="max-w-full rounded-[10px] border border-line-strong bg-canvas px-2 py-1 text-left text-xs font-medium wrap-anywhere text-ink hover:border-accent-600"
              >
                {chip.label}
                <span aria-hidden="true" className="ml-1.5 text-ink-muted">Bỏ</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={onReset}
              className="px-1 text-xs font-semibold text-accent-700 underline-offset-2 hover:underline"
            >
              Đặt lại bộ lọc
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}
