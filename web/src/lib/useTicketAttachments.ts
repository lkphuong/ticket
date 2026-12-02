import { useMutation } from '@tanstack/react-query'
import { useRef } from 'react'
import { apiClient, getStoredSessionToken } from './apiClient.ts'
import type { TicketAttachment } from '../domain/ticket.ts'

export function useTicketAttachments() {
  const uploads = useRef(new WeakMap<File, TicketAttachment>())
  return useMutation({
    mutationFn: async (files: File[]) => {
      const token = getStoredSessionToken()
      const attachments = await Promise.all(files.map(async (file) => {
        const existing = uploads.current.get(file)
        if (existing) return existing
        const attachment = await apiClient.attachments.upload(file)
        uploads.current.set(file, attachment)
        return attachment
      }))
      if (!token || getStoredSessionToken() !== token) throw new Error('Phiên đăng nhập đã thay đổi.')
      return attachments
    },
  })
}
