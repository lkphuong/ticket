import type { TicketOverview } from '@vtdesk/domain'
// High performance HTTP client connecting the frontend application to the REST API

import type { NewTicketInput, Ticket, TicketAttachment, TicketPriority, TicketStatus } from '../domain/ticket.ts'

const TOKEN_KEY = 'vtdesk_session_token'

export interface AppNotification {
  readonly id: string
  readonly recipientUsername: string
  readonly notificationType: string
  // Event kind written by the API, for example department_transfer_approved
  readonly type: string
  readonly ticketId?: string | null
  readonly title: string
  readonly body: string
  readonly isRead: boolean
  readonly createdAt: string
  readonly readAt?: string | null
}

export interface PageMeta {
  readonly total: number
  readonly page: number
  readonly limit: number
  readonly totalPages: number
}

export interface DirectoryMember {
  readonly id: string
  readonly employeeCode?: string
  readonly username: string
  readonly name: string
  readonly departments: readonly string[]
  readonly role: 'staff' | 'head'
  readonly isDepartmentHead: boolean
  readonly avatarAttachmentId?: string
}

export interface UserSessionProfile {
  readonly id: string
  readonly username: string
  readonly name: string
  readonly departments: readonly string[]
  readonly role: 'staff' | 'head'
  readonly isDepartmentHead: boolean
  readonly email?: string
  readonly avatarAttachmentId?: string
}

export interface AuthLoginResponse {
  readonly token: string
  readonly user: UserSessionProfile
}

export interface PublicDepartmentsResponse {
  readonly departments: string[]
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly errors?: Record<string, string>
  // Seconds the caller must wait before retrying, when the server rate limits the request
  readonly retryAfterSeconds?: number

  constructor(
    message: string,
    status: number,
    code?: string,
    errors?: Record<string, string>,
    retryAfterSeconds?: number,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.errors = errors
    this.retryAfterSeconds = retryAfterSeconds
  }
}

// Reads a positive whole number of seconds from a JSON field or a Retry-After header value
function parseRetryAfterSeconds(value: unknown): number | undefined {
  const seconds = Number(value)
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined
}

let inMemoryToken: string | null | undefined
let sessionExpiredHandler: (() => void) | null = null

// Lets the auth layer react once when the API rejects a stored session token
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler
}

// Translates API response codes and error bodies into contextual Vietnamese messages
function toVietnameseErrorMessage(status: number, message?: string, errors?: Record<string, string>): string {
  if (errors && Object.keys(errors).length > 0) {
    const firstKey = Object.keys(errors)[0]
    return errors[firstKey]
  }
  switch (status) {
    case 401:
      return 'Tên đăng nhập hoặc mật khẩu không chính xác.'
    case 403:
      // Preserves explicit business messages for unverified accounts or manager constraints
      if (message && (message.includes('xác thực') || message.includes('quản lý'))) return message
      return 'Bạn không có quyền thực hiện thao tác này.'
    case 404:
      return 'Yêu cầu không tồn tại hoặc đã bị xóa.'
    case 400:
      return message || 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.'
    case 409:
    case 410:
    case 413:
    case 423:
    case 429:
      // Conflict, expiry, lockout and rate limit messages carry the recovery step for the user
      return message || 'Yêu cầu chưa thể thực hiện lúc này. Vui lòng thử lại sau.'
    case 503:
      return message || 'Máy chủ tạm thời không khả dụng. Vui lòng thử lại sau.'
    case 500:
    default:
      return 'Lỗi hệ thống máy chủ. Vui lòng thử lại sau.'
  }
}

export function getStoredSessionToken(): string | null {
  if (inMemoryToken !== undefined) return inMemoryToken
  try {
    inMemoryToken = localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY)
  } catch {
    inMemoryToken = null
  }
  return inMemoryToken
}

export function subscribeToSessionChanges(onChange: (hasSession: boolean) => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== TOKEN_KEY || event.storageArea !== localStorage) return
    const token = event.newValue
    if (localStorage.getItem(TOKEN_KEY) !== token || token === inMemoryToken) return
    inMemoryToken = token
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token)
      else sessionStorage.removeItem(TOKEN_KEY)
    } catch {
      // The current tab can keep its session in memory.
    }
    onChange(Boolean(token))
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}

export function setStoredSessionToken(token: string | null): void {
  inMemoryToken = token
  try {
    if (typeof localStorage !== 'undefined') {
      if (token) {
        localStorage.setItem(TOKEN_KEY, token)
        sessionStorage?.setItem(TOKEN_KEY, token)
      } else {
        localStorage.removeItem(TOKEN_KEY)
        sessionStorage?.removeItem(TOKEN_KEY)
      }
    }
  } catch {
    // Gracefully handle restricted storage contexts
  }
}

async function readCsvResponse(response: Response, onProgress?: (fraction: number) => void): Promise<string> {
  const length = Number(response.headers.get('content-length'))
  const encoding = response.headers.get('content-encoding')?.toLowerCase()
  if (!onProgress || !response.body || !Number.isSafeInteger(length) || length <= 0 || (encoding && encoding !== 'identity')) {
    return response.text()
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const chunks: string[] = []
  let received = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(decoder.decode(value, { stream: true }))
      received += value.byteLength
      if (received < length) onProgress(received / length)
    }
    chunks.push(decoder.decode())
    return chunks.join('')
  } finally {
    reader.releaseLock()
  }
}

export class ApiClient {
  private readonly baseUrl: string

  constructor(baseUrl: string = '/api') {
    this.baseUrl = baseUrl.replace(/\/$/, '')
  }

  // Pure request dispatcher managing headers and contextual error translation
  private async request<T>(endpoint: string, options: RequestInit = {}, onCsvProgress?: (fraction: number) => void): Promise<T> {
    const token = getStoredSessionToken()
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    }

    if (token) {
      headers.Authorization = `Bearer ${token}`
    }

    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json'
    }

    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`

    let response: Response
    try {
      response = await fetch(url, { ...options, headers })
    } catch (error) {
      if (options.signal?.aborted) throw error
      throw new ApiError('Không thể kết nối đến máy chủ. Vui lòng kiểm tra đường truyền mạng.', 0)
    }

    // Handles raw text responses such as CSV file downloads
    if (response.headers.get('content-type')?.includes('text/csv')) {
      if (!response.ok) {
        throw new ApiError('Không thể xuất dữ liệu CSV.', response.status)
      }
      return (await readCsvResponse(response, onCsvProgress)) as unknown as T
    }

    let payload: any = null
    const contentType = response.headers.get('content-type') || ''
    if (contentType.includes('application/json')) {
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
    }

    if (!response.ok) {
      // Auth endpoints report their own credential failures, so only data calls signal an expired session
      if (token && token === getStoredSessionToken() &&
          ((response.status === 401 && endpoint !== '/auth/login' && endpoint !== '/auth/logout') || (response.status === 403 && endpoint === '/auth/me'))) {
        sessionExpiredHandler?.()
      }
      const message = toVietnameseErrorMessage(response.status, payload?.message, payload?.errors)
      const retryAfterSeconds = parseRetryAfterSeconds(payload?.retryAfterSeconds ?? response.headers.get('retry-after'))
      throw new ApiError(message, response.status, payload?.error, payload?.errors, retryAfterSeconds)
    }

    return payload as T
  }

  readonly auth = {
    login: async (usernameRaw: string, passwordRaw: string): Promise<AuthLoginResponse> => {
      const data = await this.request<AuthLoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: usernameRaw, password: passwordRaw }),
      })
      setStoredSessionToken(data.token)
      return data
    },

    me: async (signal?: AbortSignal): Promise<{ user: UserSessionProfile }> => {
      return this.request<{ user: UserSessionProfile }>('/auth/me', { method: 'GET', signal })
    },

    logout: async (): Promise<void> => {
      const token = getStoredSessionToken()
      try {
        await this.request('/auth/logout', { method: 'POST' })
      } finally {
        if (token === getStoredSessionToken()) setStoredSessionToken(null)
      }
    },

    // Pass null to remove the current profile picture
    updateAvatar: async (avatarAttachmentId: string | null): Promise<{ user: UserSessionProfile }> => {
      return this.request<{ user: UserSessionProfile }>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatarAttachmentId }),
      })
    },

    getDepartments: async (signal?: AbortSignal): Promise<PublicDepartmentsResponse> => {
      return this.request<PublicDepartmentsResponse>('/auth/departments', { method: 'GET', signal })
    },
  }

  readonly tickets = {
    list: async (params: Record<string, string | number | undefined> = {}, signal?: AbortSignal): Promise<{ tickets: Ticket[]; total: number; page: number; limit: number; totalPages: number }> => {
      const searchParams = new URLSearchParams()
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.append(key, String(value))
        }
      }
      const query = searchParams.toString()
      return this.request(`/tickets${query ? `?${query}` : ''}`, { method: 'GET', signal })
    },

    get: async (id: string, signal?: AbortSignal): Promise<{ ticket: Ticket; timeline: any[]; activityLog: any[]; permissions: any }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}`, { method: 'GET', signal })
    },

    waitingCount: async (signal?: AbortSignal): Promise<{ waitingCount: number }> => {
      return this.request('/tickets/overview?badge=1', { method: 'GET', signal })
    },

    overview: async (params: Record<string, string | number>, signal?: AbortSignal): Promise<TicketOverview> => {
      const query = new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]))
      return this.request(`/tickets/overview?${query}`, { method: 'GET', signal })
    },

    create: async (input: NewTicketInput): Promise<{ ticket: Ticket }> => {
      return this.request('/tickets', {
        method: 'POST',
        body: JSON.stringify(input),
      })
    },

    assign: async (id: string, selection: string | { assigneeId: string }): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/assign`, {
        method: 'PATCH',
        body: JSON.stringify(typeof selection === 'string' ? { assigneeName: selection } : selection),
      })
    },

    updatePriority: async (id: string, priority: TicketPriority): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/priority`, {
        method: 'PATCH',
        body: JSON.stringify({ priority }),
      })
    },

    updateDueDate: async (id: string, dueDate: string): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/due-date`, {
        method: 'PATCH',
        body: JSON.stringify({ dueDate }),
      })
    },

    updateStatus: async (id: string, status: TicketStatus, reason?: string): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason }),
      })
    },

    confirm: async (id: string, rating: number, feedback?: string): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ rating, feedback }),
      })
    },

    approve: async (id: string): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/approve`, { method: 'POST' })
    },

    rejectApproval: async (id: string, reason: string): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/reject-approval`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      })
    },

    rework: async (id: string, reason: string): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/rework`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      })
    },

    reopen: async (id: string, reason: string): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      })
    },

    cancel: async (id: string, reason: string): Promise<{ ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      })
    },

    addComment: async (id: string, body: string, attachments?: TicketAttachment[]): Promise<{ comment: any; ticket: Ticket }> => {
      return this.request(`/tickets/${encodeURIComponent(id)}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body, attachments }),
      })
    },

    exportCsv: async (params: Record<string, string | number | undefined> = {}, onProgress?: (fraction: number) => void): Promise<string> => {
      const searchParams = new URLSearchParams()
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.append(key, String(value))
        }
      }
      const query = searchParams.toString()
      return this.request(`/tickets/export${query ? `?${query}` : ''}`, { method: 'GET' }, onProgress)
    },
  }

  readonly attachments = {
    // Sends the raw file bytes; the original name travels in a header because the body carries no metadata
    upload: async (file: File): Promise<TicketAttachment> => {
      const { attachment } = await this.request<{ attachment: TicketAttachment }>('/attachments', {
        method: 'POST',
        body: file,
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
        },
      })
      return attachment
    },

    uploadAll: (files: File[]): Promise<TicketAttachment[]> => Promise.all(files.map((file) => this.attachments.upload(file))),

    // The session token travels in a header, so content is fetched as a blob instead of linked directly
    fetchContent: async (id: string, forDownload = false, signal?: AbortSignal): Promise<Blob> => {
      const token = getStoredSessionToken()
      const query = forDownload ? '?download=1' : ''
      let response: Response
      try {
        response = await fetch(`${this.baseUrl}/attachments/${encodeURIComponent(id)}${query}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal,
        })
      } catch (error) {
        if (signal?.aborted) throw error
        throw new ApiError('Không thể kết nối đến máy chủ. Vui lòng kiểm tra đường truyền mạng.', 0)
      }
      if (response.status === 401 && token && token === getStoredSessionToken()) sessionExpiredHandler?.()
      if (!response.ok) throw new ApiError(toVietnameseErrorMessage(response.status), response.status)
      return response.blob()
    },
  }

  readonly notifications = {
    list: async (signal?: AbortSignal): Promise<{ notifications: AppNotification[]; unreadCount: number }> => {
      return this.request('/notifications', { method: 'GET', signal })
    },
    markRead: async (id: string): Promise<void> => {
      await this.request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' })
    },
    markAllRead: async (): Promise<void> => {
      await this.request('/notifications/read-all', { method: 'PATCH' })
    },
    registerDevice: async (token: string): Promise<void> => {
      await this.request('/notifications/devices', {
        method: 'POST',
        body: JSON.stringify({ token }),
      })
    },
    unregisterDevice: async (token: string): Promise<void> => {
      await this.request(`/notifications/devices/${encodeURIComponent(token)}`, {
        method: 'DELETE',
      })
    },
  }

  readonly members = {
    directory: async (signal?: AbortSignal): Promise<{ members: DirectoryMember[] }> => {
      return this.request('/members/directory', { method: 'GET', signal })
    },
  }

  readonly reports = {
    getDashboard: async (params: Record<string, string | number | undefined> = {}): Promise<any> => {
      const searchParams = new URLSearchParams()
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.append(key, String(value))
        }
      }
      const query = searchParams.toString()
      return this.request(`/reports/dashboard${query ? `?${query}` : ''}`, { method: 'GET' })
    },
  }
}

export const apiClient = new ApiClient()
