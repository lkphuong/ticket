import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../state/useAuth.ts'
import { useEffect, useState } from 'react'
import { apiClient } from '../../lib/apiClient.ts'

export interface AttachmentObjectUrl {
  url: string | null
  failed: boolean
}

// Loads the attachment bytes into an object URL and revokes it on unmount, so media never leaks memory
export function useAttachmentObjectUrl(id: string, enabled = true): AttachmentObjectUrl {
  const { viewer, sessionScope } = useAuth()
  const attachment = useQuery({
    queryKey: ['private', sessionScope, 'attachments', id],
    queryFn: ({ signal }) => apiClient.attachments.fetchContent(id, false, signal),
    enabled: enabled && Boolean(viewer && id),
    staleTime: Infinity,
    gcTime: 30_000,
  })
  const [object, setObject] = useState<{ blob: Blob; url: string } | null>(null)

  useEffect(() => {
    if (!enabled || !attachment.data) return
    const blob = attachment.data
    let url: string | undefined
    let closed = false
    queueMicrotask(() => {
      if (closed) return
      url = URL.createObjectURL(blob)
      setObject({ blob, url })
    })
    return () => {
      closed = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [enabled, attachment.data])

  return { url: enabled && object?.blob === attachment.data ? object?.url ?? null : null, failed: enabled && attachment.isError }
}
