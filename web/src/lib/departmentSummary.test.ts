import { describe, expect, it } from 'vitest'
import type { Viewer } from '../domain/ticket.ts'
import { ALL_DEPARTMENTS, scopeViewerToDepartment, summarizeDepartments } from './departmentSummary.ts'

const multiDepartmentViewer: Viewer = {
  name: 'An',
  departments: ['Kế toán', 'Marketing', 'Pháp chế'],
  isDepartmentHead: true,
}

describe('summarizeDepartments', () => {
  it('should_return_empty_text_when_there_are_no_departments', () => {
    expect(summarizeDepartments([])).toBe('')
  })

  it('should_return_the_name_only_when_there_is_one_department', () => {
    expect(summarizeDepartments(['Kế toán'])).toBe('Kế toán')
  })

  it('should_append_remaining_count_when_there_are_several_departments', () => {
    expect(summarizeDepartments(['Kế toán', 'Marketing', 'Pháp chế'])).toBe('Kế toán +2')
  })
})

describe('scopeViewerToDepartment', () => {
  it('should_keep_every_department_when_selection_is_all', () => {
    expect(scopeViewerToDepartment(multiDepartmentViewer, ALL_DEPARTMENTS)).toBe(multiDepartmentViewer)
  })

  it('should_narrow_to_the_selected_department_when_viewer_belongs_to_it', () => {
    expect(scopeViewerToDepartment(multiDepartmentViewer, 'Marketing').departments).toEqual(['Marketing'])
  })

  it('should_keep_every_department_when_selection_is_not_one_of_the_viewer_departments', () => {
    expect(scopeViewerToDepartment(multiDepartmentViewer, 'Vận hành')).toBe(multiDepartmentViewer)
  })
})
