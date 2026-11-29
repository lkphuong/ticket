import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { belongsToDepartment, isActiveTicket, isTicketOverdue } from '../domain/ticket.ts'
import { buildDashboardKpis } from '../lib/dashboardSummary.ts'
import { describePeriod, filterTicketsByPeriod, listTicketYears } from '../lib/dashboardPeriod.ts'
import { parseDashboardFilters, serializeDashboardFilters } from '../lib/dashboardFilters.ts'
import type { DashboardFilterState } from '../lib/dashboardFilters.ts'
import { scopeViewerToDepartment, summarizeDepartments } from '../lib/departmentSummary.ts'
import { buildInbox } from '../lib/ticketInbox.ts'
import { getViewerRole } from '../lib/viewerRole.ts'
import { EmptyState } from '../components/ui/EmptyState.tsx'
import { PageHeader } from '../components/ui/PageHeader.tsx'
import { Panel } from '../components/ui/Panel.tsx'
import { Button } from '../components/ui/Button.tsx'
import { DashboardFilters } from '../components/tickets/DashboardFilters.tsx'
import { KpiCard } from '../components/tickets/KpiCard.tsx'
import { StatusBreakdown } from '../components/tickets/StatusBreakdown.tsx'
import { TicketListPanel } from '../components/tickets/TicketListPanel.tsx'
import { TicketRow } from '../components/tickets/TicketRow.tsx'
import { useTickets } from '../state/useTickets.ts'

const ROLE_DESCRIPTIONS = {
  member: 'Hàng đợi các việc chờ bạn xử lý, yêu cầu bạn đã gửi và các nhiệm vụ đang phụ trách.',
  head: 'Điều phối phân công công việc, theo dõi tiến độ phòng ban và kiểm soát hạn chót SLA.',
} as const

export function DashboardPage() {
  const { tickets: visibleTickets, viewer: accountViewer } = useTickets()
  const [searchParams, setSearchParams] = useSearchParams()
  const [now] = useState(() => new Date())
  const filters = useMemo(() => parseDashboardFilters(searchParams), [searchParams])
  const period = useMemo(() => ({ year: filters.year, month: filters.month }), [filters.year, filters.month])
  const years = useMemo(() => listTicketYears(visibleTickets, now), [visibleTickets, now])
  // Every figure on the page follows the chosen filters, so the viewer and the tickets are narrowed once here
  const viewer = useMemo(() => scopeViewerToDepartment(accountViewer, filters.department), [accountViewer, filters.department])
  const tickets = useMemo(() => filterTicketsByPeriod(visibleTickets, period), [visibleTickets, period])
  const role = getViewerRole(viewer)

  function handleFiltersChange(change: Partial<DashboardFilterState>) {
    setSearchParams(serializeDashboardFilters({ ...filters, ...change }), { replace: true })
  }

  function handleFiltersReset() {
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  const scopeParts = [
    viewer.departments.length === 1 && accountViewer.departments.length > 1 ? viewer.departments[0] : '',
    describePeriod(period),
  ].filter(Boolean)
  const inbox = buildInbox(tickets, viewer)
  const activeTickets = tickets.filter(isActiveTicket)
  const departmentQueue = tickets.filter((ticket) => isActiveTicket(ticket) && belongsToDepartment(viewer, ticket.toDepartment))
  const departmentTickets = tickets.filter((ticket) => belongsToDepartment(viewer, ticket.toDepartment))
  // Heads watch the whole department; members watch what involves them
  const overdueScope = role === 'head' ? departmentTickets : tickets
  const overdueTickets = overdueScope.filter((ticket) => isTicketOverdue(ticket, now))
  const kpis = buildDashboardKpis(role, tickets, viewer, now)

  const inboxPanel = (
    <Panel title="Việc chờ bạn xử lý">
      {inbox.length === 0 ? (
        <EmptyState
          title="Không có việc nào đang chờ bạn"
          description="Khi có yêu cầu cần bạn phân công, xử lý chuyên môn hoặc xác nhận kết quả, chúng sẽ xuất hiện tại đây."
        />
      ) : (
        inbox.map((group) => (
          <div key={group.reason} className="border-b border-line last:border-b-0">
            <h3 className="bg-ink px-4 py-1.5 font-sans text-sm font-extrabold tracking-wide text-pop">
              {group.label} ({group.tickets.length})
            </h3>
            <ul className="divide-y divide-line">
              {group.tickets.map((ticket) => (
                <TicketRow key={ticket.id} ticket={ticket} now={now} waitingOnViewer />
              ))}
            </ul>
          </div>
        ))
      )}
    </Panel>
  )

  const queuePanel = (
    <TicketListPanel
      title={`Hàng đợi ${summarizeDepartments(viewer.departments)}`}
      emptyTitle="Hàng đợi phòng ban đang trống"
      emptyDescription="Phòng bạn hiện không có yêu cầu nào chưa xử lý."
      tickets={departmentQueue}
      viewer={viewer}
      now={now}
    />
  )

  const ownTicketsPanel = (
    <TicketListPanel
      title="Yêu cầu liên quan đến bạn"
      emptyTitle="Bạn chưa có yêu cầu nào đang mở"
      emptyDescription="Các yêu cầu bạn đã gửi hoặc được phân công xử lý sẽ hiển thị tại đây."
      tickets={activeTickets}
      viewer={viewer}
      now={now}
    />
  )

  const overduePanel = (
    <TicketListPanel
      title="Yêu cầu quá hạn SLA"
      emptyTitle="Không có yêu cầu quá hạn"
      emptyDescription="Mọi yêu cầu đang mở đều còn trong thời hạn cam kết."
      tickets={overdueTickets}
      viewer={viewer}
      now={now}
    />
  )

  return (
    <>
      <PageHeader
        title="Tổng quan"
        description={ROLE_DESCRIPTIONS[role]}
        action={
          <DashboardFilters filters={filters} departments={accountViewer.departments} years={years} onChange={handleFiltersChange} />
        }
      />

      {scopeParts.length > 0 && (
        <p className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-muted">
          <span>Đang xem: {scopeParts.join(', ')}</span>
          <Button variant="ghost" size="sm" onClick={handleFiltersReset}>
            Đặt lại bộ lọc
          </Button>
        </p>
      )}

      <dl className="mb-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi, index) => (
          <KpiCard key={kpi.key} kpi={kpi} featured={index === 0 && kpis.length === 3} />
        ))}
      </dl>

      {role === 'head' && (
        <div className="mb-10">
          <StatusBreakdown title={`Phân bổ yêu cầu ${summarizeDepartments(viewer.departments)}`} tickets={departmentTickets} />
        </div>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {role === 'member' && (
          <>
            {inboxPanel}
            {ownTicketsPanel}
          </>
        )}
        {role === 'head' && (
          <>
            {inboxPanel}
            <div className="flex flex-col gap-8">
              {queuePanel}
              {overduePanel}
            </div>
          </>
        )}
      </div>
    </>
  )
}
