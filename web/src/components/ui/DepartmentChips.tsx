import { useState } from 'react'
import type { Department } from '../../domain/ticket.ts'
import { DepartmentLabel } from './DepartmentLabel.tsx'

interface DepartmentChipsProps {
  departments: readonly Department[]
}

// Shows the primary department and folds the rest behind a "+N" toggle so a long membership never breaks the layout
export function DepartmentChips({ departments }: DepartmentChipsProps) {
  const [expanded, setExpanded] = useState(false)
  if (departments.length === 0) return null

  const [primary, ...others] = departments
  const visible = expanded ? others : []

  return (
    <div className="flex flex-col items-start gap-1.5 text-xs text-ink">
      <div className="flex flex-wrap items-center gap-2">
        <DepartmentLabel department={primary} />
        {others.length > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? 'Thu gọn danh sách phòng ban' : `Xem thêm ${others.length} phòng ban`}
            onClick={() => setExpanded((open) => !open)}
            className="rounded-full border-[1.5px] border-ink px-2 py-0.5 font-bold transition-colors hover:bg-accent-100"
          >
            {expanded ? 'Thu gọn' : `+${others.length}`}
          </button>
        )}
      </div>
      {visible.map((department) => (
        <DepartmentLabel key={department} department={department} />
      ))}
    </div>
  )
}
