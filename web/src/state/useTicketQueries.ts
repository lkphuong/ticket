import { useQuery } from '@tanstack/react-query'
import { apiClient } from '../lib/apiClient.ts'
import { useAuth } from './useAuth.ts'

export function ticketQueryKey(scope: string, resource: 'list' | 'detail' | 'overview', parameter?: unknown) {
  return ['private', scope, 'tickets', resource, parameter] as const
}

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export function useTicketOverview(filters: Record<string, string | number> = {}) {
  const { sessionScope } = useAuth()
  const params = { ...filters, timeZone }
  return useQuery({
    queryKey: ticketQueryKey(sessionScope, 'overview', params),
    queryFn: ({ signal }) => apiClient.tickets.overview(params, signal),
  })
}

export function useTicketWaitingCount() {
  const { sessionScope } = useAuth()
  return useQuery({
    queryKey: ticketQueryKey(sessionScope, 'overview', { badge: true }),
    queryFn: ({ signal }) => apiClient.tickets.waitingCount(signal),
  })
}

export function useTicketDetail(id: string | undefined) {
  const { sessionScope } = useAuth()
  return useQuery({
    queryKey: ticketQueryKey(sessionScope, 'detail', id),
    queryFn: async ({ signal }) => (await apiClient.tickets.get(id!, signal)).ticket,
    enabled: Boolean(id),
  })
}
