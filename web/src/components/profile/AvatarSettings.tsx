import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
// Lets the signed-in member upload, replace or remove their profile picture

import { useRef } from 'react'
import type { ChangeEvent } from 'react'
import { apiClient, getStoredSessionToken } from '../../lib/apiClient.ts'
import { AVATAR_ACCEPT, validateAvatarFile } from '../../lib/avatarFile.ts'
import { useToast } from '../../lib/toastContext.ts'
import { useAuth } from '../../state/useAuth.ts'
import { Avatar } from '../ui/Avatar.tsx'
import { Button } from '../ui/Button.tsx'

export function AvatarSettings() {
  const { viewer, updateAvatar } = useAuth()
  const { notify } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { setError, clearErrors, formState } = useForm<{ avatar: File }>()
  const save = useMutation({
    mutationFn: async (file: File | null) => {
      const session = getStoredSessionToken()
      const id = file ? (await apiClient.attachments.upload(file)).id ?? null : null
      if (!session || session !== getStoredSessionToken()) return
      await updateAvatar(id)
      notify(file ? 'Đã cập nhật ảnh đại diện.' : 'Đã gỡ ảnh đại diện.', 'success')
    },
    onError: (error) => setError('avatar', { message: error.message }),
  })
  const error = formState.errors.avatar?.message
  const isSaving = save.isPending

  if (!viewer) return null

  function saveAvatar(file: File | null) {
    clearErrors('avatar')
    save.mutate(file)
  }

  function handleFileChosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || isSaving) return
    const problem = validateAvatarFile(file)
    if (problem) {
      setError('avatar', { message: problem })
      return
    }
    saveAvatar(file)
  }

  return (
    <section aria-labelledby="profile-avatar-heading" className="flex flex-col gap-2">
      <h3 id="profile-avatar-heading" className="text-xs font-bold tracking-wider text-ink uppercase">
        Ảnh đại diện
      </h3>
      <div className="flex items-center gap-4">
        <Avatar department={viewer.departments[0]} sizeClass="size-16" attachmentId={viewer.avatarAttachmentId} />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" disabled={isSaving} onClick={() => fileInputRef.current?.click()}>
            {viewer.avatarAttachmentId ? 'Đổi ảnh' : 'Tải ảnh lên'}
          </Button>
          {viewer.avatarAttachmentId && (
            <Button
              variant="danger"
              size="sm"
              disabled={isSaving}
              onClick={() => saveAvatar(null)}
            >
              Gỡ ảnh
            </Button>
          )}
        </div>
        <input ref={fileInputRef} type="file" accept={AVATAR_ACCEPT} className="hidden" onChange={handleFileChosen} />
      </div>
      <p className="text-xs text-ink-muted">PNG, JPEG, WebP hoặc GIF, tối đa 2 MB.</p>
      {error && (
        <p role="alert" className="text-xs text-brick-700">
          {error}
        </p>
      )}
    </section>
  )
}
