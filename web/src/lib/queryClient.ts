import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './apiClient.ts'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (attempt, error) => attempt < 1 &&
        (!(error instanceof ApiError) || error.status === 0 || error.status >= 500),
    },
  },
})
