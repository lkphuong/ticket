import { useTicketWaitingCount } from '../../state/useTicketQueries.ts'
import { useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { usePushNotifications } from '../../lib/usePushNotifications.ts'
import { ROLE_LABELS, getViewerRole } from '../../lib/viewerRole.ts'
import { useAuth } from '../../state/useAuth.ts'
import { useTickets } from '../../state/useTickets.ts'
import { ProfileSettingsModal } from '../auth/ProfileSettingsModal.tsx'
import { NotificationBell } from '../notifications/NotificationBell.tsx'
import { Avatar } from '../ui/Avatar.tsx'
import { DepartmentChips } from '../ui/DepartmentChips.tsx'
import { Icon } from '../ui/Icon.tsx'
import type { IconName } from '../ui/Icon.tsx'
import { ThemeToggle } from '../ui/ThemeToggle.tsx'
import { useDismissOnOutsideClick } from '../ui/useDismissOnOutsideClick.ts'

const NEW_TICKET_PATH = '/tickets/new'

const NAV_ITEMS: { to: string; label: string; end: boolean; icon: IconName }[] = [
  { to: '/', label: 'Tổng quan', end: true, icon: 'home' },
  { to: '/tickets', label: 'Yêu cầu hỗ trợ', end: false, icon: 'inbox' },
]

const MENU_ITEM_CLASS =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-canvas'

function sidebarLinkClass(isActive: boolean): string {
  const base =
    'flex items-center gap-2.5 rounded-[12px] border-2 px-3 py-2 text-sm font-extrabold whitespace-nowrap transition-[transform,background-color,box-shadow] lg:w-full'
  return isActive
    ? `${base} border-[#1f1715] bg-pop text-on-pop shadow-[3px_3px_0_#d8402a] lg:translate-x-1`
    : `${base} border-transparent text-[#d9cbbd] hover:border-[#574640] hover:bg-white/5 hover:text-white lg:hover:translate-x-1`
}

function WordMark() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-[10px] focus-visible:outline-white">
      <span
        aria-hidden="true"
        className="inline-flex size-8 -rotate-6 items-center justify-center rounded-[8px] border-2 border-[#1f1715] bg-pop font-display text-base text-on-pop shadow-[2px_2px_0_#d8402a]"
      >
        VT
      </span>
      <span className="hidden font-display text-2xl leading-none text-white sm:inline">VTDesk</span>
    </Link>
  )
}

function AccountMenu({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { viewer } = useTickets()
  const { logout } = useAuth()
  const role = getViewerRole(viewer)
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  useDismissOnOutsideClick(containerRef, isOpen, () => setIsOpen(false))

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label="Tài khoản"
        onClick={() => setIsOpen((open) => !open)}
        className="inline-flex rounded-full ring-2 ring-transparent transition hover:ring-white/50 focus-visible:ring-white"
      >
        <Avatar department={viewer.departments[0]} sizeClass="size-8" attachmentId={viewer.avatarAttachmentId} />
      </button>
      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-[14px] border border-line-strong bg-surface shadow-lift"
        >
          <div className="border-b border-line px-3 py-3">
            <p className="truncate text-sm font-semibold text-ink">{viewer.name}</p>
            <p className="mb-1.5 text-xs text-ink-muted">{ROLE_LABELS[role]}</p>
            <DepartmentChips departments={viewer.departments} />
          </div>
          <button
            type="button"
            role="menuitem"
            className={MENU_ITEM_CLASS}
            onClick={() => {
              setIsOpen(false)
              onOpenSettings()
            }}
          >
            <Icon name="cog" className="size-4 text-ink-muted" />
            Cài đặt tài khoản
          </button>
          <button type="button" role="menuitem" className={MENU_ITEM_CLASS} onClick={() => logout()}>
            <Icon name="logout" className="size-4 text-ink-muted" />
            Đăng xuất
          </button>
        </div>
      )}
    </div>
  )
}

export function AppShell() {
  const { data: overview } = useTicketWaitingCount()
  const { pathname } = useLocation()
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const push = usePushNotifications()
  const waitingCount = overview?.waitingCount ?? 0

  // The main column clips overflow because Sakuga effect canvases extend 160px past their control and would stretch the page
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b-[3px] border-pop bg-nav px-4 sm:gap-3 print:hidden">
        <WordMark />
        <Link
          to={NEW_TICKET_PATH}
          className="ml-1 inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border-2 border-[#1f1715] bg-pop px-3 py-1.5 text-sm font-extrabold leading-none tracking-wide whitespace-nowrap text-on-pop sm:ml-3 sm:px-3.5 shadow-[3px_3px_0_#d8402a] transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-[4px_5px_0_#d8402a] active:translate-x-px active:translate-y-px active:shadow-none"
        >
          <Icon name="plus" className="size-4 -translate-y-px" />
          Tạo yêu cầu
        </Link>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <ThemeToggle placement="inline" />
          <NotificationBell push={push} />
          <AccountMenu onOpenSettings={() => setIsSettingsOpen(true)} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="tone-dots-side relative border-b-[3px] border-nav bg-nav print:hidden lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:w-60 lg:shrink-0 lg:border-r-[3px] lg:border-b-0">
          <div className="hidden px-4 pt-4 pb-2 lg:block">
            <p className="font-display text-xl text-pop">Hỗ trợ nội bộ</p>
          </div>
          <nav aria-label="Điều hướng chính" className="flex gap-1 overflow-x-auto px-3 py-2 lg:flex-col lg:overflow-visible">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                // The list link owns every ticket route except the create form
                className={({ isActive }) =>
                  sidebarLinkClass(item.to === '/tickets' ? isActive && pathname !== NEW_TICKET_PATH : isActive)
                }
              >
                <Icon name={item.icon} className="size-4" />
                {item.label}
                {item.to === '/' && waitingCount > 0 && (
                  <span className="ml-auto rounded-full border-2 border-[#1f1715] bg-[#d8402a] px-1.5 py-0.5 text-[11px] leading-none font-extrabold text-white">
                    {waitingCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 overflow-clip px-4 pt-6 pb-12 md:px-8">
          <div className="mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>

      <ProfileSettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} push={push} />
    </div>
  )
}
