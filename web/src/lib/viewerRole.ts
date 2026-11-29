import type { Viewer } from '../domain/ticket.ts'

export type ViewerRole = 'member' | 'head'

export const ROLE_LABELS: Record<ViewerRole, string> = {
  member: 'Nhân viên',
  head: 'Trưởng phòng',
}

export function getViewerRole(viewer: Viewer): ViewerRole {
  return viewer.isDepartmentHead ? 'head' : 'member'
}
