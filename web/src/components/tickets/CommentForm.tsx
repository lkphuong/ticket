import { useForm, useWatch } from 'react-hook-form'
import { useState } from 'react'
import type { ChangeEvent } from 'react'
import type { TicketAttachment } from '../../domain/ticket.ts'
import { useTicketAttachments } from '../../lib/useTicketAttachments.ts'
import { describeOversizedFiles, selectAttachmentFiles } from '../../lib/attachmentFiles.ts'
import type { PickedFile } from '../../lib/attachmentFiles.ts'
import { SakugaTextArea } from '../sakuga/SakugaTextArea.tsx'
import { Button } from '../ui/Button.tsx'
import { FileInput } from '../ui/FileInput.tsx'
import { SelectedFileList } from './SelectedFileList.tsx'

interface CommentFormProps {
  onSubmit: (body: string, attachments?: TicketAttachment[]) => Promise<string | null>
}

export function CommentForm({ onSubmit }: CommentFormProps) {
  const { register, control, handleSubmit, reset, setError, formState } = useForm({ defaultValues: { body: '' } })
  const body = useWatch({ control, name: 'body' })
  const [pickedFiles, setPickedFiles] = useState<PickedFile[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const upload = useTicketAttachments()

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    if (formState.isSubmitting) return
    const { accepted, oversizedNames } = selectAttachmentFiles(Array.from(event.target.files ?? []))
    setPickedFiles((current) => [...current, ...accepted])
    setFileError(oversizedNames.length > 0 ? describeOversizedFiles(oversizedNames) : null)
    // Clearing the value lets the same file be picked again after it was removed or rejected
    event.target.value = ''
  }

  function removeFile(index: number) {
    if (formState.isSubmitting) return
    setPickedFiles((current) => current.filter((_, idx) => idx !== index))
    setFileError(null)
  }

  const submit = handleSubmit(async ({ body }) => {
    if (!body.trim()) return
    try {
      const attachments = await upload.mutateAsync(pickedFiles.map(({ file }) => file))
      const error = await onSubmit(body.trim(), attachments.length ? attachments : undefined)
      if (error) {
        setError('body', { message: error })
        return
      }
      reset()
      setPickedFiles([])
      setFileError(null)
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Không thể tải tệp lên.')
    }
  })

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 border-t border-line px-4 py-4">
      <label htmlFor="comment-body" className="text-xs font-bold text-ink uppercase tracking-wider">
        Thêm trao đổi & cập nhật tiến độ
      </label>
      <SakugaTextArea
        id="comment-body"
        rows={3}
        {...register('body', { validate: (value) => Boolean(value.trim()) })}
        aria-invalid={Boolean(formState.errors.body)}
        placeholder="Gửi phản hồi, yêu cầu bổ sung thông tin hoặc gửi kết quả chuyển giao..."
      />

      {formState.errors.body?.message && <p role="alert" className="text-xs text-brick-700">{formState.errors.body.message}</p>}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FileInput id="comment-attachments" selectedCount={pickedFiles.length} onChange={handleFiles} />
          <span className="text-[11px] text-ink-muted">Hồ sơ, chứng từ, hình ảnh - tối đa 10 MB/tệp (tùy chọn)</span>
        </div>
        {fileError && (
          <p role="alert" className="text-xs font-medium text-brick-700">
            {fileError}
          </p>
        )}
        <SelectedFileList files={pickedFiles} onRemove={removeFile} />
      </div>

      <Button type="submit" disabled={!body.trim() || formState.isSubmitting} className="self-start">
        {formState.isSubmitting ? 'Đang gửi...' : 'Gửi trao đổi'}
      </Button>
    </form>
  )
}
