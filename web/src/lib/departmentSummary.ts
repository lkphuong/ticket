import type { Department, Viewer } from '../domain/ticket.ts'

export const ALL_DEPARTMENTS = 'all'
export type DepartmentSelection = typeof ALL_DEPARTMENTS | string

// Short text for titles and captions: the primary department plus how many others the person also belongs to
export function summarizeDepartments(departments: readonly string[]): string {
  if (departments.length === 0) return ''
  const [primary, ...others] = departments
  return others.length === 0 ? primary : `${primary} +${others.length}`
}

// Narrows a viewer to one department so every department-based filter downstream follows the selection
export function scopeViewerToDepartment(viewer: Viewer, selection: DepartmentSelection): Viewer {
  const match = viewer.departments.find((department) => department === selection)
  if (selection === ALL_DEPARTMENTS || match === undefined) return viewer
  return { ...viewer, departments: [match as Department] }
}
