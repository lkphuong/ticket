import { useQuery } from '@tanstack/react-query'
import { apiClient, type DirectoryMember } from '../lib/apiClient.ts'
import { useAuth } from './useAuth.ts'

const EMPTY_MEMBERS: readonly DirectoryMember[] = []

export function useMemberDirectory(enabled = true) {
  const { sessionScope, viewer } = useAuth()
  const query = useQuery({
    queryKey: ['private', sessionScope, 'members'],
    queryFn: ({ signal }) => apiClient.members.directory(signal),
    enabled: enabled && Boolean(viewer),
    staleTime: 60_000,
  })
  return { members: query.data?.members ?? EMPTY_MEMBERS, isLoading: query.isLoading, error: query.error, refetch: query.refetch }
}
