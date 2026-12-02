import { isRequester } from './ticketVisibility.ts'
import type { Department, Ticket } from './ticket.ts'

export interface DepartmentMember {
  readonly id?: string
  readonly name: string
  readonly departments: readonly string[]
}

// A member may belong to several departments; this is the single rule for "is in department X"
export function belongsToDepartment(member: Pick<DepartmentMember, 'departments'>, department: string): boolean {
  return member.departments.includes(department)
}

// The first department is the primary one, used as a label and as the default when a choice is needed
export function primaryDepartment(member: Pick<DepartmentMember, 'departments'>): Department | undefined {
  return member.departments[0] as Department | undefined
}

// Acts for the department the ticket ties the person to: sender side for the requester, receiving side otherwise
export function resolveActorDepartment(ticket: Ticket, actor: DepartmentMember): Department {
  if (isRequester(ticket, actor)) return ticket.fromDepartment
  if (belongsToDepartment(actor, ticket.toDepartment)) return ticket.toDepartment
  if (belongsToDepartment(actor, ticket.fromDepartment)) return ticket.fromDepartment
  return (actor.departments[0] as Department | undefined) ?? ticket.toDepartment
}
