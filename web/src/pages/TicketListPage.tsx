import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { SakugaProgress } from '../components/sakuga/SakugaProgress.tsx'
import { useSakugaProgress } from '../components/sakuga/useSakugaProgress.ts'
import { Button } from '../components/ui/Button.tsx'
import { EmptyState } from '../components/ui/EmptyState.tsx'
import { ErrorState } from '../components/ui/ErrorState.tsx'
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.tsx'
import { Pagination } from '../components/ui/Pagination.tsx'
import { PageHeader } from '../components/ui/PageHeader.tsx'
import { TicketFilters } from '../components/tickets/TicketFilters.tsx'
import { TicketRow } from '../components/tickets/TicketRow.tsx'
import { apiClient } from '../lib/apiClient.ts'
import type { PageMeta } from '../lib/apiClient.ts'
import { triggerCsvDownload } from '../lib/ticketExport.ts'
import { DEFAULT_TICKET_FILTERS } from '../lib/ticketFilters.ts'
import type { AssignmentFilter, DueFilter, TicketFilters as TicketFiltersState } from '../lib/ticketFilters.ts'
import { isWaitingOnViewer } from '../lib/ticketInbox.ts'
import { ticketListViewerKey, toTicketFilterParams, toTicketListParams } from '../lib/ticketListQuery.ts'
import type { TicketListView } from '../lib/ticketListQuery.ts'
import { useToast } from '../lib/toastContext.ts'
import { useDebouncedValue } from '../lib/useDebouncedValue.ts'
import { getViewerRole } from '../lib/viewerRole.ts'
import { useTickets } from '../state/useTickets.ts'
import type { Ticket } from '../domain/ticket.ts'

const SEARCH_DEBOUNCE_MS = 300
const DEFAULT_PAGE_SIZE = 20
const LOAD_ERROR_FALLBACK = 'Không thể tải danh sách yêu cầu. Vui lòng thử lại.'

const LIST_DESCRIPTIONS = {
  member: 'Theo dõi yêu cầu bạn đã gửi và công việc được giao.',
  head: 'Theo dõi yêu cầu, phân công xử lý và thời hạn SLA.',
} as const

const EMPTY_SCOPE_MESSAGES = {
  all: 'Các yêu cầu bạn có quyền xem sẽ xuất hiện tại đây.',
  received: 'Chưa có yêu cầu gửi đến phòng của bạn.',
  sent: 'Bạn chưa gửi yêu cầu nào.',
  assigned: 'Bạn chưa được giao yêu cầu nào.',
} as const

type ListResult =
  | { key: string; tickets: Ticket[]; meta: PageMeta }
  | { key: string; error: string }

export function TicketListPage() {
  const { viewer } = useTickets()
  const { notify } = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  const searchParams = new URLSearchParams(location.search)
  const savedView = location.state as TicketListView | null
  const viewerId = ticketListViewerKey(viewer)
  const view: TicketListView = savedView?.viewerId === viewerId ? savedView : {
    viewerId,
    filters: {
      ...DEFAULT_TICKET_FILTERS,
      department: (searchParams.get('department') as TicketFiltersState['department']) || 'all',
      due: (searchParams.get('due') as DueFilter) || 'all',
      assignment: (searchParams.get('assignment') as AssignmentFilter) || 'all',
    },
    page: 1,
    limit: DEFAULT_PAGE_SIZE,
  }
  const { filters, page, limit } = view
  const listPath = location.pathname + location.search
  const [result, setResult] = useState<ListResult | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const exportProgress = useSakugaProgress()
  const isExporting = exportProgress.value !== null
  const [now] = useState(() => new Date())

  const query = filters.query.trim()
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS)
  const requestKey = query === debouncedQuery ? JSON.stringify(toTicketListParams(filters, page, limit)) : null
  const resultKey = JSON.stringify([viewerId, requestKey, reloadKey])
  const currentResult = result?.key === resultKey ? result : null
  const ready = currentResult && 'meta' in currentResult ? currentResult : null
  const hasFilters = Object.keys(toTicketFilterParams({ ...filters, scope: 'all', sort: 'updated_desc' })).length > 0
  const canExport = Boolean(ready?.meta.total) && !isExporting

  useEffect(() => {
    if (requestKey === null) return
    const controller = new AbortController()
    apiClient.tickets
      .list(JSON.parse(requestKey), controller.signal)
      .then(({ tickets, ...meta }) => {
        if (!controller.signal.aborted) setResult({ key: resultKey, tickets, meta })
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setResult({ key: resultKey, error: err instanceof Error ? err.message : LOAD_ERROR_FALLBACK })
      })
    return () => controller.abort()
  }, [requestKey, resultKey])

  function updateView(next: Partial<TicketListView>) {
    navigate(listPath, { replace: true, state: { ...view, ...next } })
  }

  function resetFilters() {
    updateView({ filters: { ...DEFAULT_TICKET_FILTERS, scope: filters.scope, sort: filters.sort }, page: 1 })
  }

  // The export covers every ticket matching the filters, not just the visible page
  async function handleExportCsv() {
    if (!canExport || !exportProgress.start()) return
    try {
      const csvData = await apiClient.tickets.exportCsv(toTicketFilterParams(filters), exportProgress.reportProgress)
      await exportProgress.finish()
      triggerCsvDownload(`VTDesk-tickets-${new Date().toISOString().slice(0, 10)}.csv`, csvData)
      notify('Đã xuất báo cáo CSV', 'success')
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể xuất báo cáo CSV.', 'error')
    } finally {
      exportProgress.reset()
    }
  }

  const role = getViewerRole(viewer)

  return (
    <>
      <PageHeader
        title="Yêu cầu hỗ trợ"
        description={LIST_DESCRIPTIONS[role]}
      />
      <div className="mb-4">
        <TicketFilters
          filters={filters}
          onChange={(next) => updateView({ filters: next, page: 1 })}
          onReset={resetFilters}
          onExportCsv={() => void handleExportCsv()}
          exportDisabled={!canExport}
          isExporting={isExporting}
        />
      </div>
      {exportProgress.value !== null && (
        <SakugaProgress label="Đang chuẩn bị báo cáo CSV" value={exportProgress.value} onDone={exportProgress.onDone} />
      )}
      {!currentResult ? (
        <LoadingSkeleton label="Đang tải danh sách yêu cầu" />
      ) : 'error' in currentResult ? (
        <ErrorState title="Không tải được danh sách yêu cầu" description={currentResult.error} onRetry={() => setReloadKey((key) => key + 1)} />
      ) : (
        <section aria-label="Kết quả yêu cầu" className="manga-panel">
          <div className="rounded-t-[11px] border-b-[2.5px] border-ink bg-accent-100 px-4 py-2.5 text-xs font-semibold text-ink">
            <span role="status">{currentResult.meta.total} yêu cầu</span>
          </div>
          {currentResult.tickets.length === 0 ? (
            <div className="overflow-hidden rounded-b-[11px]">
              <EmptyState
                title={hasFilters ? 'Không tìm thấy yêu cầu phù hợp' : 'Chưa có yêu cầu'}
                description={hasFilters ? 'Thử đổi từ khóa hoặc mở rộng phạm vi tìm kiếm.' : EMPTY_SCOPE_MESSAGES[filters.scope]}
                action={hasFilters && (
                  <Button variant="secondary" size="sm" onClick={resetFilters}>
                    Đặt lại bộ lọc
                  </Button>
                )}
              />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {currentResult.tickets.map((ticket) => (
                <TicketRow
                  key={ticket.id}
                  ticket={ticket}
                  now={now}
                  waitingOnViewer={isWaitingOnViewer(ticket, viewer)}
                  returnToList={{ to: listPath, state: view }}
                />
              ))}
            </ul>
          )}
          {currentResult.meta.total > 10 && (
            <Pagination
              {...currentResult.meta}
              onPageChange={(nextPage) => updateView({ page: nextPage })}
              onLimitChange={(nextLimit) => updateView({ limit: nextLimit, page: 1 })}
            />
          )}
        </section>
      )}
    </>
  )
}
