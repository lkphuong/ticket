import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
// In-app notification bell with real-time unread counter, dropdown feed, and foreground push delivery

import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiClient } from '../../lib/apiClient.ts'
import type { AppNotification } from '../../lib/apiClient.ts'
import { subscribeToForegroundPush } from '../../lib/firebaseMessaging.ts'
import { formatDateTime } from '../../lib/formatDate.ts'
import { useToast } from '../../lib/toastContext.ts'
import type { PushNotificationControls } from '../../lib/usePushNotifications.ts'
import { useAuth } from '../../state/useAuth.ts'
import { Button } from '../ui/Button.tsx'
import { Icon } from '../ui/Icon.tsx'

const NOTIFICATION_POLL_INTERVAL_MS = 15000
const HOME_PATH = '/'

interface NotificationBellProps {
  push: PushNotificationControls
}

export function NotificationBell({ push }: NotificationBellProps) {
  const navigate = useNavigate()
  const { notify } = useToast()
  const { sessionScope } = useAuth()
  const client = useQueryClient()
  const queryKey = ['private', sessionScope, 'notifications'] as const
  const feed = useQuery({
    queryKey,
    queryFn: ({ signal }) => apiClient.notifications.list(signal),
    refetchInterval: NOTIFICATION_POLL_INTERVAL_MS,
  })
  const read = useMutation({
    mutationFn: (id: string | null) => id ? apiClient.notifications.markRead(id) : apiClient.notifications.markAllRead(),
    onSuccess: () => client.invalidateQueries({ queryKey }),
  })
  const { notifications = [], unreadCount = 0 } = feed.data ?? {}
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!push.isEnabled) return
    return subscribeToForegroundPush((message) => {
      notify(`${message.title}: ${message.body}`, 'info')
      void client.invalidateQueries({ queryKey: ['private', sessionScope, 'notifications'] })
    })
  }, [push.isEnabled, notify, client, sessionScope])

  // Dismisses popover when clicking outside the panel container
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  async function handleMarkAllAsRead() {
    try {
      await read.mutateAsync(null)
      notify('Đã đánh dấu tất cả thông báo là đã đọc.', 'info')
    } catch {
      notify('Không thể cập nhật trạng thái thông báo.', 'error')
    }
  }

  async function handleNotificationClick(item: AppNotification) {
    if (!item.isRead) {
      try {
        await read.mutateAsync(item.id)
      } catch {
        // Proceed with navigation regardless of read-state failure
      }
    }
    setIsOpen(false)
    if (item.ticketId) {
      navigate(`/tickets/${item.ticketId}`)
    } else if (item.type.startsWith('department_transfer')) {
      navigate(HOME_PATH)
    }
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        aria-label={`Thông báo (${unreadCount} chưa đọc)`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="relative inline-flex size-8 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/20 hover:text-white focus-visible:outline-white"
      >
        <Icon name="bell" className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brick-500 px-1 text-[10px] font-bold text-on-accent shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed inset-x-4 top-16 z-50 rounded-[12px] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-80 border border-line-strong bg-surface p-0 shadow-lift">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-ink uppercase tracking-wider">Thông báo</span>
              {unreadCount > 0 && (
                <span className="rounded bg-mine-100 px-1.5 py-0.5 text-[10px] font-semibold text-mine-800">
                  {unreadCount} mới
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                disabled={read.isPending}
                className="text-xs font-medium text-accent-700 hover:underline"
              >
                Đọc tất cả
              </button>
            )}
          </div>

          {push.isSupported && push.permission === 'default' && (
            <div className="border-b border-line bg-canvas p-3">
              <p className="text-xs text-ink-muted">Nhận thông báo tức thì khi có yêu cầu mới hoặc cập nhật trạng thái.</p>
              <Button
                variant="secondary"
                size="sm" className="mt-2 w-full"
                disabled={push.isBusy}
                onClick={() => void push.enable()}
              >
                Bật thông báo đẩy trình duyệt
              </Button>
            </div>
          )}

          <div className="max-h-80 overflow-y-auto divide-y divide-line">
            {feed.isPending ? (
              <p className="px-4 py-8 text-center text-xs text-ink-muted">Đang tải thông báo...</p>
            ) : !feed.data && feed.error ? (
              <Button variant="secondary" size="sm" className="m-3" onClick={() => void feed.refetch()}>Thử tải lại thông báo</Button>
            ) : notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-ink-muted">Không có thông báo nào.</p>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNotificationClick(item)}
                  className={`flex w-full flex-col gap-1 p-3 text-left transition-colors hover:bg-canvas ${
                    !item.isRead ? 'bg-accent-100/20' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`text-xs ${!item.isRead ? 'font-bold text-ink' : 'font-medium text-ink-muted'}`}>
                      {item.title}
                    </span>
                    {!item.isRead && (
                      <span className="mt-1 size-1.5 shrink-0 rounded-full bg-accent-600" aria-label="Chưa đọc" />
                    )}
                  </div>
                  <p className="text-xs text-ink leading-relaxed">{item.body}</p>
                  <span className="text-[10px] text-ink-muted">{formatDateTime(item.createdAt)}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
