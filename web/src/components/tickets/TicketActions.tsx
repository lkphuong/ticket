import { Controller, useForm, useWatch } from 'react-hook-form'
import { useState } from 'react'
import { SakugaTextField } from '../sakuga/SakugaTextField.tsx'
import { useMemberDirectory } from '../../state/useMemberDirectory.ts'
import { PRIORITY_LABELS, STATUS_LABELS, TICKET_PRIORITIES } from '../../domain/ticket.ts'
import type { Ticket, TicketPriority, Viewer } from '../../domain/ticket.ts'
import {
  HANDLER_STATUSES,
  canApproveResult,
  canAssign,
  canCancel,
  canConfirmResult,
  canEditDueDate,
  canEditPriority,
  canReopen,
  canUpdateProgress,
} from '../../lib/ticketPermissions.ts'
import { canTransition } from '../../domain/ticketTransitions.ts'
import { Button } from '../ui/Button.tsx'
import { SakugaRating } from '../sakuga/SakugaRating.tsx'
import { CONTROL_CLASS } from '../ui/controlStyles.ts'
import { DatePicker } from '../ui/DatePicker.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Select } from '../ui/Select.tsx'
import { STATUS_MARK_CLASSES } from './ticketStyles.ts'

const RATING_VALUES = [1, 2, 3, 4, 5]
const RATING_LABELS: Record<number, string> = {
  1: 'Chưa đạt yêu cầu',
  2: 'Cần hoàn thiện thêm',
  3: 'Đạt yêu cầu cơ bản',
  4: 'Tốt và đúng hạn',
  5: 'Xuất sắc vượt mong đợi',
}

const PRIORITY_OPTIONS = TICKET_PRIORITIES.map((priority) => ({
  value: priority,
  label: PRIORITY_LABELS[priority],
}))

interface TicketActionsProps {
  ticket: Ticket
  viewer: Viewer
  onAssign: (assigneeId: string, assigneeName: string) => Promise<string | null>
  onChangeStatus: (status: Ticket['status']) => Promise<string | null>
  onConfirm: (rating: number, feedback?: string) => Promise<string | null>
  onApprove: () => Promise<string | null>
  onRejectApproval: (reason: string) => Promise<string | null>
  onReopen: (reason: string) => Promise<string | null>
  onChangePriority?: (priority: TicketPriority) => Promise<string | null>
  onChangeDueDate?: (dueDate: string) => Promise<string | null>
  onCancelTicket?: (reason: string) => Promise<string | null>
}

function AssignSection({ ticket, onAssign }: Pick<TicketActionsProps, 'ticket' | 'onAssign'>) {
  const { members, isLoading, error, refetch } = useMemberDirectory()
  const candidates = members.filter((member) => member.departments.includes(ticket.toDepartment))
  const labelCounts = new Map<string, number>()
  const codeCounts = new Map<string, number>()
  const labelFor = (member: typeof candidates[number]) => `${member.name} (${member.username})`
  for (const member of candidates) {
    const label = labelFor(member)
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1)
    if (member.employeeCode) codeCounts.set(member.employeeCode, (codeCounts.get(member.employeeCode) ?? 0) + 1)
  }
  const options = candidates.map((member) => {
    const label = labelFor(member)
    if (labelCounts.get(label) === 1) return { value: member.id, label }
    const code = member.employeeCode && codeCounts.get(member.employeeCode) === 1
      ? member.employeeCode : member.id
    return { value: member.id, label: `${label} · ${code}` }
  })
  const current = candidates.find((member) => member.id === ticket.assigneeId)
    ?? (!ticket.assigneeId && candidates.filter((member) => member.name === ticket.assigneeName).length === 1
      ? candidates.find((member) => member.name === ticket.assigneeName) : undefined)
  const { control, handleSubmit, setError, formState } = useForm({ defaultValues: { assigneeId: current?.id ?? '' } })
  const assigneeId = useWatch({ control, name: 'assigneeId' })
  const selected = candidates.find((member) => member.id === assigneeId)
  const submit = handleSubmit(async () => {
    if (!selected || selected.id === current?.id) return
    const problem = await onAssign(selected.id, selected.name)
    if (problem) setError('assigneeId', { message: problem })
  })

  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <label htmlFor="assignee" className="text-xs font-bold text-ink uppercase tracking-wider">
        Phân công chuyên viên xử lý
      </label>
      <Controller control={control} name="assigneeId" render={({ field }) => (
        <Select
          id="assignee"
          value={field.value || current?.id || ''}
          options={options}
          onChange={field.onChange}
          invalid={Boolean(formState.errors.assigneeId)}
          describedBy={formState.errors.assigneeId ? 'assignee-error' : undefined}
          placeholder={isLoading ? 'Đang tải danh sách nhân sự...' : 'Chọn nhân sự tiếp nhận'}
        />
      )} />
      {formState.errors.assigneeId && <p id="assignee-error" role="alert" className="text-xs text-brick-700">{formState.errors.assigneeId.message}</p>}
      {error && <Button variant="secondary" onClick={() => void refetch()}>Thử tải lại danh sách nhân sự</Button>}
      <Button type="submit" disabled={!selected || selected.id === current?.id || formState.isSubmitting}>
        {ticket.assigneeName ? 'Chuyển giao người xử lý' : 'Xác nhận phân công'}
      </Button>
    </form>
  )
}

function ProgressSection({ ticket, onChangeStatus }: Pick<TicketActionsProps, 'ticket' | 'onChangeStatus'>) {
  const [isUpdating, setIsUpdating] = useState(false)

  async function update(status: Ticket['status']) {
    setIsUpdating(true)
    try {
      await onChangeStatus(status)
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-bold text-ink uppercase tracking-wider">Cập nhật tiến trình thực hiện</p>
      <ul className="flex flex-col gap-1.5">
        {HANDLER_STATUSES.map((status) => {
          const isCurrent = ticket.status === status
          const isSelectable = !isCurrent && canTransition(ticket.status, status)
          return (
            <li key={status}>
              <button
                type="button"
                disabled={!isSelectable || isUpdating}
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => void update(status)}
                className={`flex w-full items-center gap-2.5 rounded-[10px] border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-600/40 ${
                  isCurrent
                    ? 'border-accent-600 bg-accent-100 font-semibold text-ink'
                    : isSelectable
                      ? 'border-line-strong bg-surface text-ink hover:border-accent-600 hover:bg-canvas'
                      : 'cursor-not-allowed border-line bg-canvas text-ink-muted opacity-60'
                }`}
              >
                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${STATUS_MARK_CLASSES[status]}`} />
                <span className="flex-1">{STATUS_LABELS[status]}</span>
                {isCurrent && <span className="text-[11px] font-semibold text-accent-700">Hiện tại</span>}
                {isSelectable && <Icon name="chevronRight" className="size-4 text-ink-muted" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function PrioritySection({ ticket, onChangePriority }: Required<Pick<TicketActionsProps, 'ticket' | 'onChangePriority'>>) {
  const { control, handleSubmit, setError, formState } = useForm({ defaultValues: { priority: ticket.priority } })
  const priority = useWatch({ control, name: 'priority' })
  const submit = handleSubmit(async (values) => {
    const error = await onChangePriority(values.priority)
    if (error) setError('priority', { message: error })
  })
  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <p className="text-xs font-bold text-ink uppercase tracking-wider">Điều chỉnh mức độ ưu tiên</p>
      <div className="flex items-center gap-2">
        <Controller control={control} name="priority" render={({ field }) => (
          <Select ariaLabel="Mức độ ưu tiên" value={field.value} options={PRIORITY_OPTIONS} onChange={field.onChange} invalid={Boolean(formState.errors.priority)} />
        )} />
        <Button type="submit" variant="secondary" className="shrink-0" disabled={priority === ticket.priority || formState.isSubmitting}>Cập nhật</Button>
      </div>
      <ActionError message={formState.errors.priority?.message} />
    </form>
  )
}

function DueDateSection({ ticket, onChangeDueDate }: Required<Pick<TicketActionsProps, 'ticket' | 'onChangeDueDate'>>) {
  const { control, handleSubmit, setError, formState } = useForm({ defaultValues: { dueDate: ticket.dueDate ?? '' } })
  const dueDate = useWatch({ control, name: 'dueDate' })
  const submit = handleSubmit(async (values) => {
    const error = await onChangeDueDate(values.dueDate)
    if (error) setError('dueDate', { message: error })
  })
  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <p className="text-xs font-bold text-ink uppercase tracking-wider">Gia hạn / Đổi hạn hoàn thành</p>
      <div className="flex items-center gap-2">
        <Controller control={control} name="dueDate" rules={{ required: true }} render={({ field }) => (
          <DatePicker id="extend-due-date" value={field.value} onChange={field.onChange} className="flex-1" invalid={Boolean(formState.errors.dueDate)} />
        )} />
        <Button type="submit" variant="secondary" className="shrink-0" disabled={!dueDate || dueDate === ticket.dueDate || formState.isSubmitting}>Gia hạn</Button>
      </div>
      <ActionError message={formState.errors.dueDate?.message} />
    </form>
  )
}

function ActionError({ message }: { message?: string }) {
  return message && <p role="alert" className="text-xs text-brick-700">{message}</p>
}

function ActionTextField({ name, label, placeholder, value, onChange, error }: {
  name: string; label: string; placeholder: string; value: string; onChange: (value: string) => void; error?: string
}) {
  return (
    <SakugaTextField name={name} label={label} type="text" placeholder={placeholder} value={value} onChange={onChange}
      invalid={Boolean(error)} fallback={<input type="text" aria-label={label} aria-invalid={Boolean(error)}
        placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} className={CONTROL_CLASS} />} />
  )
}

function ReasonForm({ label, placeholder, actionLabel, onSubmit, onBack, disabled = false }: {
  label: string; placeholder: string; actionLabel: string; onSubmit: (reason: string) => Promise<string | null>;
  onBack?: () => void; disabled?: boolean
}) {
  const { control, handleSubmit, setError, formState } = useForm({ defaultValues: { reason: '' } })
  const reason = useWatch({ control, name: 'reason' })
  const submit = handleSubmit(async (values) => {
    if (!values.reason.trim() || disabled) return
    const error = await onSubmit(values.reason.trim())
    if (error) setError('reason', { message: error })
  })
  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <Controller control={control} name="reason" render={({ field }) => (
        <ActionTextField name={field.name} label={label} placeholder={placeholder}
          value={field.value} onChange={field.onChange} error={formState.errors.reason?.message} />
      )} />
      <ActionError message={formState.errors.reason?.message} />
      <div className={onBack ? 'flex items-center gap-2' : 'contents'}>
        <Button type="submit" variant="danger" size={onBack ? 'sm' : 'md'} disabled={!reason.trim() || formState.isSubmitting || disabled}>
          {actionLabel}
        </Button>
        {onBack && <Button variant="ghost" size="sm" disabled={formState.isSubmitting} onClick={onBack}>Quay lại</Button>}
      </div>
    </form>
  )
}

function CancelSection({ onCancel }: { onCancel: NonNullable<TicketActionsProps['onCancelTicket']> }) {
  const [isOpen, setIsOpen] = useState(false)
  if (!isOpen) {
    return <Button variant="ghost" size="sm" className="self-start text-brick-700" onClick={() => setIsOpen(true)}>Hủy bỏ yêu cầu này</Button>
  }
  return (
    <div className="flex flex-col gap-2.5 rounded-[10px] border border-brick-500/30 bg-brick-100/30 p-3">
      <p className="text-xs font-bold text-brick-700 uppercase">Xác nhận hủy yêu cầu</p>
      <ReasonForm label="Lý do hủy yêu cầu" placeholder="Lý do hủy yêu cầu (bắt buộc)..." actionLabel="Xác nhận hủy"
        onSubmit={onCancel} onBack={() => setIsOpen(false)} />
    </div>
  )
}

function ConfirmSection({ onConfirm }: Pick<TicketActionsProps, 'onConfirm'>) {
  const { control, handleSubmit, setError, formState } = useForm({ defaultValues: { rating: 0, feedback: '' } })
  const rating = useWatch({ control, name: 'rating' })
  const submit = handleSubmit(async ({ rating, feedback }) => {
    if (!rating) return
    const error = await onConfirm(rating, feedback.trim() || undefined)
    if (error) setError('root', { message: error })
  })
  return (
    <form className="flex flex-col gap-3 rounded-[10px] border border-moss-700/30 bg-moss-100/20 p-3" onSubmit={submit}>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-xs font-bold text-ink uppercase tracking-wider">Nghiệm thu & Đánh giá kết quả</legend>
        <Controller control={control} name="rating" render={({ field }) => (
          <SakugaRating value={field.value} onChange={field.onChange} fallback={
            <div className="flex flex-wrap gap-1.5">
              {RATING_VALUES.map((value) => (
                <label key={value} className={`cursor-pointer rounded-[10px] border px-3 py-1.5 text-xs font-bold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-600 ${rating === value
                  ? 'border-accent-600 bg-accent-600 text-on-accent shadow-sm'
                  : 'border-line-strong bg-surface text-ink hover:bg-canvas'}`}>
                  <input type="radio" name={field.name} value={value} checked={rating === value}
                    onChange={() => field.onChange(value)} className="sr-only" />
                  {value}
                </label>
              ))}
            </div>
          } />
        )} />
        <p className="min-h-5 text-xs font-medium text-ink-muted">{rating ? RATING_LABELS[rating] : 'Chọn điểm từ 1 đến 5'}</p>
      </fieldset>
      <Controller control={control} name="feedback" render={({ field }) => (
        <ActionTextField name={field.name} label="Ghi chú đánh giá thêm" placeholder="Ghi chú thêm (tùy chọn)"
          value={field.value} onChange={field.onChange} />
      )} />
      <ActionError message={formState.errors.root?.message} />
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" disabled={!rating || formState.isSubmitting}>Nghiệm thu và gửi Trưởng phòng duyệt</Button>
      </div>
    </form>
  )
}

function ApproveSection({ onApprove, onRejectApproval }: Pick<TicketActionsProps, 'onApprove' | 'onRejectApproval'>) {
  const [isDeciding, setIsDeciding] = useState(false)

  async function decide(action: () => Promise<string | null>) {
    setIsDeciding(true)
    try {
      return await action()
    } finally {
      setIsDeciding(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-[10px] border border-ochre-500/30 bg-ochre-100/20 p-3">
      <p className="text-xs font-bold text-ink uppercase tracking-wider">Duyệt nghiệm thu của phòng bạn</p>
      <Button disabled={isDeciding} onClick={() => void decide(onApprove)}>Duyệt nghiệm thu và đóng yêu cầu</Button>
      <ReasonForm label="Lý do từ chối duyệt" placeholder="Lý do từ chối duyệt..." actionLabel="Từ chối duyệt"
        disabled={isDeciding} onSubmit={(reason) => decide(() => onRejectApproval(reason))} />
    </div>
  )
}

export function TicketActions({
  ticket,
  viewer,
  onAssign,
  onChangeStatus,
  onConfirm,
  onApprove,
  onRejectApproval,
  onReopen,
  onChangePriority,
  onChangeDueDate,
  onCancelTicket,
}: TicketActionsProps) {
  const showAssign = canAssign(ticket, viewer)
  const showProgress = canUpdateProgress(ticket, viewer)
  const showPriority = canEditPriority(ticket, viewer) && Boolean(onChangePriority)
  const showDueDate = canEditDueDate(ticket, viewer) && Boolean(onChangeDueDate)
  const showCancel = canCancel(ticket, viewer) && Boolean(onCancelTicket)
  const showConfirm = canConfirmResult(ticket, viewer)
  const showApprove = canApproveResult(ticket, viewer)
  const showReopen = canReopen(ticket, viewer)

  if (!showAssign && !showProgress && !showConfirm && !showApprove && !showReopen && !showPriority && !showDueDate && !showCancel) {
    return <p className="px-4 py-4 text-xs text-ink-muted">Bạn không có quyền thao tác trên yêu cầu này.</p>
  }

  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      {showAssign && <AssignSection key={ticket.assigneeId ?? ticket.assigneeName ?? 'none'} ticket={ticket} onAssign={onAssign} />}
      {showProgress && <ProgressSection ticket={ticket} onChangeStatus={onChangeStatus} />}
      {showPriority && onChangePriority && <PrioritySection key={ticket.priority} ticket={ticket} onChangePriority={onChangePriority} />}
      {showDueDate && onChangeDueDate && <DueDateSection key={ticket.dueDate ?? ''} ticket={ticket} onChangeDueDate={onChangeDueDate} />}
      {showConfirm && <ConfirmSection onConfirm={onConfirm} />}
      {showApprove && <ApproveSection onApprove={onApprove} onRejectApproval={onRejectApproval} />}
      {showReopen && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-ink-muted">Kết quả chưa đạt hoặc phát sinh thêm việc?</p>
          <ReasonForm label="Lý do làm lại" placeholder="Lý do (bắt buộc)..."
            actionLabel={ticket.status === 'closed' ? 'Mở lại yêu cầu để xử lý tiếp' : 'Yêu cầu làm lại'} onSubmit={onReopen} />
        </div>
      )}
      {showCancel && onCancelTicket && <CancelSection onCancel={onCancelTicket} />}
    </div>
  )
}
