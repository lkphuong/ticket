import { Controller, useForm, useWatch } from 'react-hook-form'
import type { FieldErrors } from 'react-hook-form'
import { useTicketAttachments } from '../lib/useTicketAttachments.ts'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { PRIORITY_LABELS, TICKET_PRIORITIES } from '../domain/ticket.ts'
import type { NewTicketInput, Viewer } from '../domain/ticket.ts'
import { belongsToDepartment } from '../domain/ticket.ts'
import { ApiError } from '../lib/apiClient.ts'
import { describeOversizedFiles, selectAttachmentFiles } from '../lib/attachmentFiles.ts'
import type { PickedFile } from '../lib/attachmentFiles.ts'
import { validateNewTicket } from '../lib/validateNewTicket.ts'
import { ENTERPRISE_TEMPLATES } from '../lib/ticketTemplates.ts'
import type { TicketTemplate } from '../lib/ticketTemplates.ts'
import { useToast } from '../lib/toastContext.ts'
import { SakugaTextArea } from '../components/sakuga/SakugaTextArea.tsx'
import { Button } from '../components/ui/Button.tsx'
import { SakugaSubmitButton } from '../components/sakuga/SakugaSubmitButton.tsx'
import { CONTROL_CLASS } from '../components/ui/controlStyles.ts'
import { DatePicker } from '../components/ui/DatePicker.tsx'
import { DepartmentTile } from '../components/ui/DepartmentLabel.tsx'
import { FileInput } from '../components/ui/FileInput.tsx'
import { SakugaTextField } from '../components/sakuga/SakugaTextField.tsx'
import { FormField } from '../components/ui/FormField.tsx'
import { SelectedFileList } from '../components/tickets/SelectedFileList.tsx'
import { PageHeader } from '../components/ui/PageHeader.tsx'
import { Select } from '../components/ui/Select.tsx'
import { toIsoDate } from '../lib/calendar.ts'
import { summarizeDepartments } from '../lib/departmentSummary.ts'
import { useDepartmentDirectory } from '../state/useDepartmentDirectory.ts'
import { useTickets } from '../state/useTickets.ts'

const MILLISECONDS_IN_DAY = 86400000

const PRIORITY_OPTIONS = TICKET_PRIORITIES.map((priority) => ({ value: priority, label: PRIORITY_LABELS[priority] }))

// A member of a single department sends from it automatically; a member of several must choose
function buildEmptyInput(viewer: Viewer): NewTicketInput {
  return {
    title: '',
    description: '',
    purpose: '',
    expectedResult: '',
    priority: 'medium',
    fromDepartment: viewer.departments.length === 1 ? viewer.departments[0] : '',
    toDepartment: '',
    dueDate: '',
    attachments: [],
  }
}

export function NewTicketPage() {
  const { viewer, createTicket } = useTickets()
  const { notify } = useToast()
  const directory = useDepartmentDirectory()
  const { departments } = directory
  const navigate = useNavigate()
  const { control, handleSubmit, reset, setError, setValue, formState } = useForm<NewTicketInput>({
    defaultValues: buildEmptyInput(viewer),
    resolver: (values) => {
      const found = validateNewTicket(values, viewer, new Date())
      const errors: FieldErrors<NewTicketInput> = Object.fromEntries(
        Object.entries(found).map(([key, message]) => [key, { type: 'validate', message }]),
      )
      return Object.keys(errors).length ? { values: {}, errors } : { values, errors: {} }
    },
    shouldFocusError: false,
  })
  const { errors, isSubmitting } = formState
  const fromDepartment = useWatch({ control, name: 'fromDepartment' })
  const toDepartment = useWatch({ control, name: 'toDepartment' })
  const upload = useTicketAttachments()
  const [todayIso] = useState(() => toIsoDate(new Date()))
  const [pickedFiles, setPickedFiles] = useState<PickedFile[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  useLayoutEffect(() => {
    if (Object.keys(errors).length === 0) return
    const field = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    if (!field) return
    field.focus({ preventScroll: true })
    field.scrollIntoView({ block: 'center' })
  }, [errors])

  function applyTemplate(template: TicketTemplate) {
    // Calculates target calendar date from suggested business turnaround days
    const suggestedTarget = new Date(Date.now() + template.suggestedDays * MILLISECONDS_IN_DAY)
    const calculatedIsoDate = toIsoDate(suggestedTarget)

    if (isSubmitting) return
    reset({
      ...buildEmptyInput(viewer),
      fromDepartment: fromDepartment,
      ...template.values,
      toDepartment: template.targetDepartment,
      dueDate: calculatedIsoDate,
      attachments: pickedFiles.map(({ attachment }) => attachment),
    })
    setSelectedTemplateId(template.id)
    notify(`Đã áp dụng mẫu: ${template.name}`, 'info')
  }

  function clearTemplate() {
    if (isSubmitting) return
    reset(buildEmptyInput(viewer))
    setPickedFiles([])
    setSelectedTemplateId(null)
    notify('Đã làm trống mẫu nhập liệu', 'info')
  }

  function changePickedFiles(next: PickedFile[]) {
    setPickedFiles(next)
    setValue('attachments', next.map(({ attachment }) => attachment), { shouldValidate: formState.isSubmitted })
  }

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    if (isSubmitting) return
    const { accepted, oversizedNames } = selectAttachmentFiles(Array.from(event.target.files ?? []))
    changePickedFiles([...pickedFiles, ...accepted])
    if (oversizedNames.length > 0) notify(describeOversizedFiles(oversizedNames), 'error')
    // Clearing the value lets the same file be picked again after it was removed or rejected
    event.target.value = ''
  }

  function removeAttachment(index: number) {
    changePickedFiles(pickedFiles.filter((_, idx) => idx !== index))
  }

  const submit = handleSubmit(async (input) => {
    try {
      const attachments = await upload.mutateAsync(pickedFiles.map(({ file }) => file))
      const ticket = await createTicket({ ...input, attachments })
      notify(`Đã gửi yêu cầu ${ticket.code} thành công`, 'success')
      navigate(`/tickets/${ticket.id}`)
    } catch (error) {
      if (error instanceof ApiError) {
        for (const key of Object.keys(input) as Array<keyof NewTicketInput>) {
          if (error.errors?.[key]) setError(key, { type: 'server', message: error.errors[key] })
        }
      }
      notify(error instanceof Error ? error.message : 'Không thể tạo yêu cầu', 'error')
    }
  }, () => notify('Vui lòng kiểm tra và hoàn thiện các mục bắt buộc', 'error'))

  const hasSeveralDepartments = viewer.departments.length > 1
  const sendingOptions = viewer.departments.map((department) => ({
    value: department,
    label: department,
    leading: <DepartmentTile department={department} />,
  }))
  const departmentOptions = departments.filter((department) => department !== fromDepartment).map((department) => ({
    value: department,
    label: department,
    leading: <DepartmentTile department={department} />,
  }))
  const isSendingBetweenOwnDepartments =
    toDepartment !== '' && fromDepartment !== '' && belongsToDepartment(viewer, toDepartment)

  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageHeader
        centered
        title="Tạo yêu cầu hỗ trợ"
        description={`Khởi tạo yêu cầu từ phòng ${fromDepartment || summarizeDepartments(viewer.departments)} gửi đến phòng ban nghiệp vụ tương ứng. Trưởng phòng nhận sẽ tiếp nhận và điều phối chuyên viên xử lý.`}
      />

      <section aria-labelledby="templates-heading" className="manga-panel mb-6 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
          <div>
            <h2 id="templates-heading" className="font-display text-xl text-ink">
              Mẫu yêu cầu doanh nghiệp thường gặp
            </h2>
            <p className="text-xs text-ink-muted">Bấm chọn để tự động điền các thông tin chuẩn hoá theo quy trình:</p>
          </div>
          {selectedTemplateId && (
            <Button variant="ghost" size="sm" onClick={clearTemplate}>
              Làm trống biểu mẫu
            </Button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {ENTERPRISE_TEMPLATES.map((tmpl) => {
            const isSelected = selectedTemplateId === tmpl.id
            return (
              <button
                key={tmpl.id}
                type="button"
                onClick={() => applyTemplate(tmpl)}
                className={`rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition-all ${
                  isSelected
                    ? 'border-accent-600 bg-accent-100 text-accent-800'
                    : 'border-line-strong bg-canvas text-ink hover:border-accent-600 hover:bg-surface'
                }`}
              >
                [{tmpl.targetDepartment}] {tmpl.name}
              </button>
            )
          })}
        </div>
      </section>

      <form ref={formRef} onSubmit={submit} noValidate className="manga-panel">
        <div className="flex flex-col gap-5 px-4 py-5 md:px-6">
          <FormField id="title" label="Tiêu đề yêu cầu" help="Tóm tắt ngắn gọn việc cần hỗ trợ." error={errors.title?.message}>
            <Controller name="title" control={control} render={({ field }) => (
              <SakugaTextField
                id="title"
                label="Tiêu đề yêu cầu"
                type="text"
                name="title"
                placeholder="Ví dụ: Cấp tài khoản email và quyền VPN cho nhân sự mới"
                value={field.value}
                invalid={Boolean(errors.title)}
                describedBy={errors.title ? 'title-error' : undefined}
                onChange={field.onChange}
                fallback={
                  <input
                    id="title"
                    value={field.value}
                    onChange={field.onChange}
                    aria-invalid={Boolean(errors.title)}
                    aria-describedby={errors.title ? 'title-error' : undefined}
                    placeholder="Ví dụ: Cấp tài khoản email và quyền VPN cho nhân sự mới"
                    className={CONTROL_CLASS}
                  />
                }
              />
            ) } />
          </FormField>

          {hasSeveralDepartments && (
            <FormField id="fromDepartment" label="Phòng ban gửi" hint="Bạn thuộc nhiều phòng ban; hãy chọn phòng đứng tên yêu cầu này." error={errors.fromDepartment?.message}>
              <Controller name="fromDepartment" control={control} render={({ field }) => (
                <Select<NewTicketInput['fromDepartment']>
                  id="fromDepartment"
                  value={field.value}
                  options={sendingOptions}
                  onChange={field.onChange}
                  placeholder="Chọn phòng ban gửi"
                  invalid={Boolean(errors.fromDepartment)}
                  describedBy={errors.fromDepartment ? 'fromDepartment-error' : undefined}
                />
              ) } />
            </FormField>
          )}

          {directory.error && <Button variant="secondary" onClick={() => void directory.refetch()}>Thử tải lại danh sách phòng ban</Button>}
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField id="toDepartment" label="Phòng ban tiếp nhận & xử lý" error={errors.toDepartment?.message}>
              <Controller name="toDepartment" control={control} render={({ field }) => (
                <Select<NewTicketInput['toDepartment']>
                  id="toDepartment"
                  value={field.value}
                  options={departmentOptions}
                  onChange={field.onChange}
                  placeholder="Chọn phòng ban tiếp nhận"
                  invalid={Boolean(errors.toDepartment)}
                  describedBy={errors.toDepartment ? 'toDepartment-error' : undefined}
                />
              ) } />
            </FormField>
            <FormField id="priority" label="Mức độ ưu tiên" error={errors.priority?.message}>
              <Controller name="priority" control={control} render={({ field }) => (
                <Select
                  id="priority"
                  value={field.value}
                  options={PRIORITY_OPTIONS}
                  onChange={field.onChange}
                />
              ) } />
            </FormField>
          </div>

          {isSendingBetweenOwnDepartments && (
            <p role="status" className="text-xs text-ink-muted">
              Phòng {toDepartment} cũng là phòng của bạn. Bạn vẫn có thể được giao xử lý chính yêu cầu này.
            </p>
          )}

          <FormField
            id="description"
            label="Nội dung mô tả chi tiết"
            hint="Nêu rõ phạm vi công việc cần phòng ban tiếp nhận phối hợp giải quyết."
            error={errors.description?.message}
          >
            <Controller name="description" control={control} render={({ field }) => (
              <SakugaTextArea
                id="description"
                rows={5}
                value={field.value}
                onChange={field.onChange}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? 'description-error' : undefined}
              />
            ) } />
          </FormField>

          <FormField
            id="purpose"
            label="Mục đích nghiệp vụ"
            hint="Lý do cần thực hiện yêu cầu này và công việc hoặc dự án liên quan."
            error={errors.purpose?.message}
          >
            <Controller name="purpose" control={control} render={({ field }) => (
              <SakugaTextArea
                id="purpose"
                rows={2}
                value={field.value}
                onChange={field.onChange}
                aria-invalid={Boolean(errors.purpose)}
                aria-describedby={errors.purpose ? 'purpose-error' : undefined}
              />
            ) } />
          </FormField>

          <FormField
            id="expectedResult"
            label="Kết quả chuyển giao mong muốn"
            hint="Sản phẩm, tài liệu hoặc kết quả cụ thể khi hoàn tất yêu cầu."
            error={errors.expectedResult?.message}
          >
            <Controller name="expectedResult" control={control} render={({ field }) => (
              <SakugaTextArea
                id="expectedResult"
                rows={2}
                value={field.value}
                onChange={field.onChange}
                aria-invalid={Boolean(errors.expectedResult)}
                aria-describedby={errors.expectedResult ? 'expectedResult-error' : undefined}
              />
            ) } />
          </FormField>

          <FormField
            id="dueDate"
            label="Thời hạn hoàn thành (SLA)"
            hint="Để trống nếu không có mốc thời gian bắt buộc."
            error={errors.dueDate?.message}
          >
            <Controller name="dueDate" control={control} render={({ field }) => (
              <DatePicker
                id="dueDate"
                value={field.value}
                onChange={field.onChange}
                min={todayIso}
                invalid={Boolean(errors.dueDate)}
                describedBy={errors.dueDate ? 'dueDate-error' : undefined}
                className="sm:max-w-56"
              />
            ) } />
          </FormField>

          <FormField
            id="attachments"
            label="Hồ sơ tài liệu đính kèm"
            hint="Đính kèm tối đa 5 tệp tin (hợp đồng, hóa đơn, biên bản, danh sách), tối đa 10 MB/tệp."
            error={errors.attachments?.message}
          >
            <FileInput
              id="attachments"
              selectedCount={pickedFiles.length}
              onChange={handleFiles}
              invalid={Boolean(errors.attachments)}
              describedBy={errors.attachments ? 'attachments-error' : undefined}
            />
          </FormField>

          <SelectedFileList files={pickedFiles} onRemove={(index) => { if (!isSubmitting) removeAttachment(index) }} />
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3 md:px-6">
          <Button variant="secondary" onClick={() => navigate(-1)}>
            Hủy bỏ
          </Button>
          <SakugaSubmitButton disabled={isSubmitting}>
            {isSubmitting ? 'Đang gửi...' : 'Gửi yêu cầu'}
          </SakugaSubmitButton>
        </div>
      </form>
    </div>
  )
}
