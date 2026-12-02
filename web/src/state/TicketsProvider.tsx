import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { Ticket, Viewer } from '../domain/ticket.ts'
import { apiClient, getStoredSessionToken } from '../lib/apiClient.ts'
import { TicketsContext, type TicketsContextValue } from './ticketsContext.ts'
import { useAuth } from './useAuth.ts'
import { ticketQueryKey } from './useTicketQueries.ts'

type SaveTicket = () => Promise<{ ticket: Ticket }>

export function TicketsProvider({ viewer, children }: { viewer: Viewer; children: ReactNode }) {
  const client = useQueryClient()
  const { sessionScope } = useAuth()
  const { mutateAsync } = useMutation({
    mutationFn: ({ save }: { save: SaveTicket; token: string | null }) => save(),
    onSuccess: async ({ ticket }, { token }) => {
      if (!token || token !== getStoredSessionToken()) return
      const detailKey = ticketQueryKey(sessionScope, 'detail', ticket.id)
      await client.cancelQueries({ queryKey: detailKey })
      if (token !== getStoredSessionToken()) return
      client.setQueryData(detailKey, ticket)
      void client.invalidateQueries({
        queryKey: ['private', sessionScope, 'tickets'],
        predicate: ({ queryKey }) => queryKey[3] !== 'detail',
      })
      void client.invalidateQueries({ queryKey: ['private', sessionScope, 'notifications'] })
    },
  })

  const saveTicket = (save: SaveTicket) => mutateAsync({ save, token: getStoredSessionToken() })
  async function report(save: SaveTicket, fallback: string): Promise<string | null> {
    try {
      await saveTicket(save)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : fallback
    }
  }

  const api = apiClient.tickets
  const value: TicketsContextValue = {
    viewer,
    createTicket: async (input) => (await saveTicket(() => api.create(input))).ticket,
    assignTicket: (id, assigneeId) => report(() => api.assign(id, { assigneeId }), 'Không thể phân công yêu cầu.'),
    changeStatus: (id, status, reason) => report(() => api.updateStatus(id, status, reason), 'Không thể cập nhật tiến trình.'),
    confirmResult: (id, rating, feedback) => report(() => api.confirm(id, rating, feedback), 'Không thể nghiệm thu kết quả.'),
    approveResult: (id) => report(() => api.approve(id), 'Không thể duyệt nghiệm thu.'),
    rejectApproval: (id, reason) => report(() => api.rejectApproval(id, reason), 'Không thể từ chối duyệt nghiệm thu.'),
    addComment: (id, body, attachments) => report(() => api.addComment(id, body, attachments), 'Không thể gửi bình luận.'),
    changePriority: (id, priority) => report(() => api.updatePriority(id, priority), 'Không thể thay đổi mức ưu tiên.'),
    changeDueDate: (id, date) => report(() => api.updateDueDate(id, date), 'Không thể thay đổi hạn chót.'),
    cancelTicket: (id, reason) => report(() => api.cancel(id, reason), 'Không thể hủy yêu cầu.'),
    reopenTicket: (id, status, reason) => report(
      () => status === 'resolved' ? api.rework(id, reason) : api.reopen(id, reason),
      'Không thể mở lại yêu cầu.',
    ),
  }
  return <TicketsContext.Provider value={value}>{children}</TicketsContext.Provider>
}
