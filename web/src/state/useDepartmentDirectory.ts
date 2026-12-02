import type { Department } from '../domain/ticket.ts'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '../lib/apiClient.ts'
import { useAuth } from './useAuth.ts'

const EMPTY_DEPARTMENTS: readonly Department[] = []

export function useDepartmentDirectory(enabled = true) {
  const { sessionScope, viewer } = useAuth()
  const query = useQuery({
    queryKey: ['private', sessionScope, 'departments'],
    queryFn: ({ signal }) => apiClient.auth.getDepartments(signal),
    enabled: enabled && Boolean(viewer),
    staleTime: 60_000,
  })
  return { departments: (query.data?.departments as Department[] | undefined) ?? EMPTY_DEPARTMENTS, isLoading: query.isLoading, error: query.error, refetch: query.refetch }
}
