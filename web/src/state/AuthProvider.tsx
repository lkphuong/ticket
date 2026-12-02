import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Department, Viewer } from '../domain/ticket.ts'
import { apiClient, getStoredSessionToken, setSessionExpiredHandler, setStoredSessionToken, subscribeToSessionChanges } from '../lib/apiClient.ts'
import type { UserSessionProfile } from '../lib/apiClient.ts'
import { AuthContext } from './authContext.ts'

function toViewer(user: UserSessionProfile): Viewer {
  return {
    id: user.id, username: user.username, name: user.name, departments: [...user.departments] as Department[],
    role: user.role, isDepartmentHead: user.isDepartmentHead, avatarAttachmentId: user.avatarAttachmentId,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const [hasSession, setHasSession] = useState(() => Boolean(getStoredSessionToken()))
  const [sessionExpired, setSessionExpired] = useState(false)
  const [generation, setGeneration] = useState(0)
  const sessionKey = ['session', generation] as const
  const profile = useQuery({
    queryKey: sessionKey,
    queryFn: async ({ signal }) => (await apiClient.auth.me(signal)).user,
    enabled: hasSession,
    refetchInterval: 60_000,
  })

  const endSession = useCallback((expired: boolean) => {
    setGeneration((value) => value + 1)
    setStoredSessionToken(null)
    setHasSession(false)
    setSessionExpired(expired)
    void client.cancelQueries()
    client.clear()
  }, [client])

  useEffect(() => {
    setSessionExpiredHandler(() => endSession(true))
    const unsubscribe = subscribeToSessionChanges((active) => {
      void client.cancelQueries()
      client.clear()
      setGeneration((value) => value + 1)
      setHasSession(active)
      setSessionExpired(false)
    })
    return () => {
      unsubscribe()
      setSessionExpiredHandler(null)
    }
  }, [client, endSession])

  const loginMutation = useMutation({
    mutationFn: ({ username, password }: { username: string; password: string }) => apiClient.auth.login(username, password),
    gcTime: 0,
  })
  const logoutMutation = useMutation({ mutationFn: apiClient.auth.logout })
  const avatarMutation = useMutation({ mutationFn: apiClient.auth.updateAvatar })

  async function login(username: string, password: string, beforeCommit?: () => Promise<void>): Promise<boolean> {
    const result = await loginMutation.mutateAsync({ username, password })
    await beforeCommit?.()
    if (result.token !== getStoredSessionToken()) return false
    const nextGeneration = generation + 1
    await client.cancelQueries()
    if (result.token !== getStoredSessionToken()) return false
    client.clear()
    client.setQueryData(['session', nextGeneration], result.user)
    setGeneration(nextGeneration)
    setSessionExpired(false)
    setHasSession(true)
    return true
  }

  async function logout(): Promise<void> {
    if (logoutMutation.isPending) return
    const token = getStoredSessionToken()
    const logoutRequest = logoutMutation.mutateAsync()
    try {
      await logoutRequest
    } catch {
      // The local session ends even if its server-side revocation failed.
    } finally {
      const current = getStoredSessionToken()
      if (!current || current === token) endSession(false)
    }
  }

  async function updateAvatar(id: string | null): Promise<void> {
    const token = getStoredSessionToken()
    const result = await avatarMutation.mutateAsync(id)
    if (!token || token !== getStoredSessionToken()) return
    client.setQueryData(sessionKey, result.user)
    await client.invalidateQueries({ queryKey: ['private'], predicate: ({ queryKey }) => queryKey[2] === 'members' })
  }

  const viewer = hasSession && profile.data ? toViewer(profile.data) : null
  const sessionScope = JSON.stringify([generation, viewer?.id, viewer?.username, viewer?.name, viewer?.role, viewer?.departments])
  useEffect(() => {
    client.removeQueries({
      queryKey: ['private'],
      predicate: ({ queryKey }) => queryKey[1] !== sessionScope,
    })
  }, [client, sessionScope])

  return (
    <AuthContext.Provider value={{
      viewer, sessionScope, sessionExpired,
      isLoading: hasSession && profile.isPending,
      error: hasSession && !viewer && profile.isError ? profile.error.message : null,
      login, logout, updateAvatar,
      refreshViewer: async () => { await profile.refetch() },
    }}>
      {children}
    </AuthContext.Provider>
  )
}
