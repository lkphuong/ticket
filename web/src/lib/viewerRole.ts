import type { Viewer } from '../domain/ticket.ts'

export type ViewerRole = 'member' | 'head'

export const ROLE_LABELS: Record<ViewerRole, string> = {
  member: 'Nhân viên',
  head: 'Trưởng phòng',
}

// Visual indicator stripe on the header reflects the active role lens
export const ROLE_STRIPE_CLASSES: Record<ViewerRole, string> = {
  member: 'bg-blue-700',
  head: 'bg-sea-700',
}

export function getViewerRole(viewer: Viewer): ViewerRole {
  return viewer.isDepartmentHead ? 'head' : 'member'
}
