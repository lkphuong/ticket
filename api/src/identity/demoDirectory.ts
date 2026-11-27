import { DEPARTMENTS, DEPARTMENT_CODE_PREFIXES, MEMBERS, deterministicUuid } from '@vtdesk/domain'
import { ACTIVE_DIRECTORY_STATUS } from './identityProvider.ts'
import type { DirectoryAccount, DirectoryDepartment } from './identityProvider.ts'
import { InMemoryIdentityProvider } from './inMemoryIdentityProvider.ts'

export const DEMO_PIN = 'ticket123'

export interface DemoGroupCodes {
  readonly headGroupCode: string
}

// Departments of the sample organisation, keyed like corporate directory rows
export function buildDemoDepartments(): DirectoryDepartment[] {
  return DEPARTMENTS.map((name) => ({ code: DEPARTMENT_CODE_PREFIXES[name], name }))
}

// Sample employees for local development and tests; ids match the seeded members so tickets keep their owners
export function buildDemoAccounts(groups: DemoGroupCodes): DirectoryAccount[] {
  const departments = buildDemoDepartments()
  return MEMBERS.map((member) => ({
    id: deterministicUuid(`member:${member.username}`),
    code: member.username,
    sale: member.username,
    name: member.name,
    pin: DEMO_PIN,
    isActive: true,
    isLocked: false,
    status: ACTIVE_DIRECTORY_STATUS,
    groupCodes: member.isDepartmentHead ? [groups.headGroupCode] : [],
    departments: departments.filter((department) => (member.departments as readonly string[]).includes(department.name)),
  }))
}

export function createDemoIdentityProvider(groups: DemoGroupCodes): InMemoryIdentityProvider {
  return new InMemoryIdentityProvider(buildDemoAccounts(groups), buildDemoDepartments())
}
