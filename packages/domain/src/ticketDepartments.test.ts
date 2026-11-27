import { describe, expect, it } from 'vitest'
import type { Ticket } from './ticket.ts'
import { belongsToDepartment, primaryDepartment, resolveActorDepartment } from './ticketDepartments.ts'

const ticket = {
  requesterName: 'Bình',
  fromDepartment: 'Marketing',
  toDepartment: 'Kế toán',
} as Ticket

describe('ticket departments', () => {
  it('should_belong_to_every_listed_department_when_member_has_several', () => {
    const member = { name: 'Hà', departments: ['Kế toán', 'Marketing'] }
    expect(belongsToDepartment(member, 'Marketing')).toBe(true)
    expect(belongsToDepartment(member, 'Pháp chế')).toBe(false)
  })

  it('should_use_the_first_department_as_primary_when_member_has_several', () => {
    expect(primaryDepartment({ departments: ['Kế toán', 'Marketing'] })).toBe('Kế toán')
    expect(primaryDepartment({ departments: [] })).toBeUndefined()
  })

  it('should_act_for_the_sending_department_when_actor_is_the_requester', () => {
    const requester = { name: 'Bình', departments: ['Kế toán', 'Marketing'] }
    expect(resolveActorDepartment(ticket, requester)).toBe('Marketing')
  })

  it('should_act_for_the_receiving_department_when_actor_belongs_to_it', () => {
    const handler = { name: 'Hà', departments: ['Pháp chế', 'Kế toán'] }
    expect(resolveActorDepartment(ticket, handler)).toBe('Kế toán')
  })

  it('should_act_for_the_sending_department_when_actor_only_belongs_to_it', () => {
    const sendingHead = { name: 'Quân', departments: ['Marketing', 'Pháp chế'] }
    expect(resolveActorDepartment(ticket, sendingHead)).toBe('Marketing')
  })
})
