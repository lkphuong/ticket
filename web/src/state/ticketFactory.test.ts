import { describe, expect, it } from 'vitest'
import type { NewTicketInput, Viewer } from '../domain/ticket.ts'
import { filterVisibleTickets } from '../lib/ticketVisibility.ts'
import { ENTERPRISE_TEMPLATES } from '../lib/ticketTemplates.ts'
import { validateNewTicket } from '../lib/validateNewTicket.ts'
import { buildTicket } from './ticketFactory.ts'

const now = new Date('2026-06-15T09:00:00.000Z')
const requester: Viewer = { name: 'Nguyễn Minh Anh', departments: ['Kinh doanh'], isDepartmentHead: false }
const accountingHead: Viewer = { name: 'Ngô Bích Ngọc', departments: ['Kế toán'], isDepartmentHead: true }

const input: NewTicketInput = {
  title: '  Hoàn ứng công tác  ',
  description: 'Hoàn ứng công tác phí chuyến đi Đà Nẵng',
  purpose: 'Đóng khoản tạm ứng trước khi khóa sổ',
  expectedResult: 'Phiếu hoàn ứng được duyệt',
  priority: 'high',
  fromDepartment: 'Kinh doanh',
  toDepartment: 'Kế toán',
  dueDate: '2026-06-20',
  attachments: [{ name: 'chung-tu.pdf', sizeKb: 120 }],
}

describe('creating a ticket', () => {
  it('should_create_open_ticket_with_given_identity_and_injected_timestamp', () => {
    const first = buildTicket(input, requester, { id: 'id-1', code: 'TCK-KT-2606-001' }, now)
    expect(first.status).toBe('open')
    expect(first.title).toBe('Hoàn ứng công tác')
    expect(first.createdAt).toBe(now.toISOString())
    expect(first.statusHistory).toEqual([{ status: 'open', at: now.toISOString(), actor: { name: requester.name, department: 'Kinh doanh' } }])
    expect(first.id).toBe('id-1')
    expect(first.code).toBe('TCK-KT-2606-001')
  })

  it('should_appear_in_the_receiving_head_queue_and_the_requester_list', () => {
    const ticket = buildTicket(input, requester, { id: 'id-2', code: 'TCK-KT-2606-002' }, now)
    expect(filterVisibleTickets([ticket], accountingHead)).toEqual([ticket])
    expect(filterVisibleTickets([ticket], requester)).toEqual([ticket])
  })

  it('should_refuse_to_build_when_sending_department_is_missing', () => {
    expect(() => buildTicket({ ...input, fromDepartment: '' }, requester, { id: 'id-4', code: 'TCK-KT-2606-004' }, now)).toThrow('sending department')
  })

  it('should_record_the_chosen_sending_department_when_requester_belongs_to_several', () => {
    const multi: Viewer = { ...requester, departments: ['Kinh doanh', 'Marketing'] }
    const ticket = buildTicket({ ...input, fromDepartment: 'Marketing' }, multi, { id: 'id-5', code: 'TCK-KT-2606-005' }, now)
    expect(ticket.fromDepartment).toBe('Marketing')
    expect(ticket.statusHistory?.[0].actor?.department).toBe('Marketing')
  })

  it('should_refuse_to_build_when_target_department_is_missing', () => {
    expect(() => buildTicket({ ...input, toDepartment: '' }, requester, { id: 'id-3', code: 'TCK-KT-2606-003' }, now)).toThrow('target department')
  })
})

describe('templates', () => {
  it.each(['Công nghệ thông tin', 'Kế toán', 'Pháp chế', 'Hành chính', 'Nhân sự'] as const)(
    'should_offer_a_valid_template_when_target_department_is_%s',
    (department) => {
      const template = ENTERPRISE_TEMPLATES.find((candidate) => candidate.targetDepartment === department)
      expect(template).toBeDefined()
      const filled: NewTicketInput = { ...input, ...template?.values, dueDate: '', attachments: [] }
      expect(validateNewTicket(filled, requester, now)).toEqual({})
    },
  )

  it('should_flag_due_date_in_the_past_relative_to_the_injected_clock', () => {
    expect(validateNewTicket({ ...input, dueDate: '2026-06-14' }, requester, now).dueDate).toContain('quá khứ')
    expect(validateNewTicket({ ...input, dueDate: '2026-06-15' }, requester, now).dueDate).toBeUndefined()
  })
})
