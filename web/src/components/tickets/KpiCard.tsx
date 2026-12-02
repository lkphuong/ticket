import type { DashboardKpi, KpiTone } from '../../lib/dashboardSummary.ts'
import { Icon } from '../ui/Icon.tsx'
import type { IconName } from '../ui/Icon.tsx'

const DEFAULT_KPI_ICON: IconName = 'inbox'

const KPI_ICONS: Record<string, IconName> = {
  waiting: 'inbox',
  assigned: 'user',
  sent: 'file',
  unassigned: 'inbox',
  in_progress: 'clock',
  overdue: 'alert',
  sla: 'check',
}

const VALUE_TONE_CLASSES: Record<KpiTone, string> = {
  neutral: 'text-ink',
  accent: 'text-accent-600',
  danger: 'text-brick-500',
  success: 'text-moss-700',
}

// A heavier left slab marks the tone so a glance across the row shows what needs attention
const SLAB_TONE_CLASSES: Record<KpiTone, string> = {
  neutral: 'bg-ink',
  accent: 'bg-accent-600',
  danger: 'bg-brick-500',
  success: 'bg-moss-700',
}

interface KpiCardProps {
  kpi: DashboardKpi
  featured?: boolean
}

export function KpiCard({ kpi, featured = false }: KpiCardProps) {
  return (
    <div className={`manga-panel relative flex overflow-hidden ${featured ? 'lg:col-span-2' : ''}`}>
      <span aria-hidden="true" className={`w-3 shrink-0 border-r-[2.5px] border-ink ${SLAB_TONE_CLASSES[kpi.tone]}`} />
      <div className="tone-dots-corner relative min-w-0 flex-1 px-4 py-3">
        <dt className="flex items-center gap-1.5 text-xs font-extrabold text-ink-muted">
          <Icon name={KPI_ICONS[kpi.key] ?? DEFAULT_KPI_ICON} className="size-4" />
          <span className="truncate">{kpi.label}</span>
        </dt>
        <dd className={`mt-1 font-display leading-none ${featured ? 'text-7xl' : 'text-5xl'} ${VALUE_TONE_CLASSES[kpi.tone]}`}>{kpi.value}</dd>
        <dd className="mt-1.5 text-xs font-medium text-ink-muted">{kpi.hint}</dd>
      </div>
    </div>
  )
}
