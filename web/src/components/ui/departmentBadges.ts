import type { CSSProperties } from 'react'
import type { Department } from '../../domain/ticket.ts'
import type { IconName } from './Icon.tsx'

interface DepartmentBadge {
  code: string
  icon: IconName
  ground: string
  ink: string
}

// Each department is an icon on a solid colour; the full name is always written beside it
const DEPARTMENT_BADGES: Record<Department, DepartmentBadge> = {
  'Công nghệ thông tin': { code: 'CNTT', icon: 'monitor', ground: '#34407a', ink: '#ffffff' },
  'Nhân sự': { code: 'NS', icon: 'users', ground: '#a3263f', ink: '#ffffff' },
  'Kế toán': { code: 'KT', icon: 'calculator', ground: '#2e6b4f', ink: '#ffffff' },
  Marketing: { code: 'MKT', icon: 'megaphone', ground: '#d9a441', ink: '#1f1715' },
  'Kinh doanh': { code: 'KD', icon: 'briefcase', ground: '#c4501f', ink: '#ffffff' },
  'Vận hành': { code: 'VH', icon: 'cog', ground: '#1f1715', ink: '#ffffff' },
  'Pháp chế': { code: 'PC', icon: 'scale', ground: '#5b3a8f', ink: '#ffffff' },
  'Hành chính': { code: 'HC', icon: 'building', ground: '#6b5f5a', ink: '#ffffff' },
}

const DEFAULT_BADGE: DepartmentBadge = { code: 'PB', icon: 'building', ground: '#6b5f5a', ink: '#ffffff' }

export function departmentCode(department: Department): string {
  return DEPARTMENT_BADGES[department]?.code ?? DEFAULT_BADGE.code
}

export function departmentIcon(department: Department): IconName {
  return DEPARTMENT_BADGES[department]?.icon ?? DEFAULT_BADGE.icon
}

export function badgeStyleFor(department: Department): CSSProperties {
  const badge = DEPARTMENT_BADGES[department] ?? DEFAULT_BADGE
  return { backgroundColor: badge.ground, color: badge.ink }
}
