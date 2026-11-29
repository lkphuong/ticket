import type { Department } from '../../domain/ticket.ts'
import { badgeStyleFor, departmentIcon } from './departmentBadges.ts'
import { Icon } from './Icon.tsx'

interface DepartmentTileProps {
  department: Department
  sizeClass?: string
}

export function DepartmentTile({ department, sizeClass = 'size-6' }: DepartmentTileProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-[8px] border-[1.5px] border-ink ${sizeClass}`}
      style={badgeStyleFor(department)}
    >
      <Icon name={departmentIcon(department)} className="size-[80%]" />
    </span>
  )
}

export function DepartmentLabel({ department }: { department: Department }) {
  return (
    <span className="inline-flex items-center gap-2">
      <DepartmentTile department={department} />
      <span>{department}</span>
    </span>
  )
}
