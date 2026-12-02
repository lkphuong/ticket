import { useTicketOverview } from '../state/useTicketQueries.ts'
import type { InboxReason } from '@vtdesk/domain'
import { ErrorState } from '../components/ui/ErrorState.tsx'
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.tsx'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { describePeriod } from '../lib/dashboardPeriod.ts'
import { parseDashboardFilters, serializeDashboardFilters } from '../lib/dashboardFilters.ts'
import type { DashboardFilterState } from '../lib/dashboardFilters.ts'
import { scopeViewerToDepartment, summarizeDepartments } from '../lib/departmentSummary.ts'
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
  const { viewer: accountViewer } = useTickets()
  const [searchParams, setSearchParams] = useSearchParams()
  const [now] = useState(() => new Date())
  const filters = useMemo(() => parseDashboardFilters(searchParams), [searchParams])
  const period = useMemo(() => ({ year: filters.year, month: filters.month }), [filters.year, filters.month])
  const [inboxPages, setInboxPages] = useState<Partial<Record<InboxReason, number>>>({})
  const overview = useTicketOverview({ ...Object.fromEntries(serializeDashboardFilters(filters)), ...inboxPages })
  const viewer = useMemo(() => scopeViewerToDepartment(accountViewer, filters.department), [accountViewer, filters.department])
  const role = getViewerRole(viewer)

  function handleFiltersChange(change: Partial<DashboardFilterState>) {
    setInboxPages({})
    setSearchParams(serializeDashboardFilters({ ...filters, ...change }), { replace: true })
  }

  function handleFiltersReset() {
    setInboxPages({})
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  const scopeParts = [
    viewer.departments.length === 1 && accountViewer.departments.length > 1 ? viewer.departments[0] : '',
    describePeriod(period),
  ].filter(Boolean)
  const { data } = overview
  const years = data?.years ?? [String(now.getFullYear())]

  const inboxPanel = (
    <Panel title="Việc chờ bạn xử lý">
      {!data?.inbox.length ? (
        <EmptyState
          title="Không có việc nào đang chờ bạn"
          description="Khi có yêu cầu cần bạn phân công, xử lý chuyên môn hoặc xác nhận kết quả, chúng sẽ xuất hiện tại đây."
        />
      ) : (
        data.inbox.map((group) => (
          <div key={group.reason} className="border-b border-line last:border-b-0">
            <h3 className="bg-nav px-4 py-1.5 font-sans text-sm font-extrabold tracking-wide text-ochre-500">
              {group.label} ({group.total})
            </h3>
            <ul className="divide-y divide-line">
              {group.tickets.map((ticket) => (
                <TicketRow key={ticket.id} ticket={ticket} now={now} waitingOnViewer />
              ))}
            </ul>
            {group.total > group.pageSize && (
              <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-2">
                <Button variant="secondary" size="sm" disabled={group.page <= 1} onClick={() => setInboxPages((pages) => ({ ...pages, [group.reason]: group.page - 1 }))}>
                  Trước
                </Button>
                <span className="text-xs">{group.page} / {Math.ceil(group.total / group.pageSize)}</span>
                <Button variant="secondary" size="sm" disabled={group.page * group.pageSize >= group.total} onClick={() => setInboxPages((pages) => ({ ...pages, [group.reason]: group.page + 1 }))}>
                  Sau
                </Button>
              </div>
            )}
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
      tickets={data?.departmentQueue.tickets ?? []}
      total={data?.departmentQueue.total ?? 0}
      viewer={viewer}
      now={now}
    />
  )

  const ownTicketsPanel = (
    <TicketListPanel
      title="Yêu cầu liên quan đến bạn"
      emptyTitle="Bạn chưa có yêu cầu nào đang mở"
      emptyDescription="Các yêu cầu bạn đã gửi hoặc được phân công xử lý sẽ hiển thị tại đây."
      tickets={data?.active.tickets ?? []}
      total={data?.active.total ?? 0}
      viewer={viewer}
      now={now}
    />
  )

  const overduePanel = (
    <TicketListPanel
      title="Yêu cầu quá hạn SLA"
      emptyTitle="Không có yêu cầu quá hạn"
      emptyDescription="Mọi yêu cầu đang mở đều còn trong thời hạn cam kết."
      tickets={data?.overdue.tickets ?? []}
      total={data?.overdue.total ?? 0}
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

      {overview.isPending ? <LoadingSkeleton label="Đang tải tổng quan" /> : !data ? (
        <ErrorState title="Không tải được tổng quan" description={overview.error?.message ?? 'Vui lòng thử lại.'} onRetry={() => void overview.refetch()} />
      ) : <>
      <dl className="mb-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {data.kpis.map((kpi, index) => (
          <KpiCard key={kpi.key} kpi={kpi} featured={index === 0 && data.kpis.length === 3} />
        ))}
      </dl>

      {role === 'head' && (
        <div className="mb-10">
          <StatusBreakdown title={`Phân bổ yêu cầu ${summarizeDepartments(viewer.departments)}`} counts={data.statusCounts} />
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
      </>}
    </>
  )
}
