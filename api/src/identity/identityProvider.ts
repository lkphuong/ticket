// Value that marks an active record in the directory status columns
export const ACTIVE_DIRECTORY_STATUS = 4

export interface DirectoryDepartment {
  readonly code: string
  readonly name: string
}

// An employee record as the corporate directory exposes it; the pin is kept only for verification
export interface DirectoryAccount {
  readonly id: string
  readonly code: string
  readonly sale: string
  readonly name: string
  readonly email?: string
  readonly avatar?: string
  readonly pin: string
  readonly isActive: boolean
  readonly isLocked: boolean
  readonly status: number
  readonly groupCodes: readonly string[]
  readonly departments: readonly DirectoryDepartment[]
}

// Read-only view of the corporate directory that owns identities, groups and departments
export interface IIdentityProvider {
  // Several records may share one sale code, so every candidate is returned for the caller to disambiguate
  findAccountsBySale(sale: string): Promise<DirectoryAccount[]>
  // Departments currently in operation
  listDepartments(): Promise<DirectoryDepartment[]>
  readDirectory(headGroupCode: string): Promise<CorporateDirectory>
}

// An account may sign in only while it is active, unlocked and flagged as in service
export function isAccountEligible(account: DirectoryAccount): boolean {
  return account.isActive && !account.isLocked && account.status === ACTIVE_DIRECTORY_STATUS
}

export interface DirectoryPerson {
  readonly id: string
  readonly employeeCode?: string
  readonly username: string
  readonly name: string
  readonly departments: readonly string[]
  readonly isDepartmentHead: boolean
}

export interface CorporateDirectory {
  readonly people: DirectoryPerson[]
  readonly departments: DirectoryDepartment[]
}

export function orderedDepartments(departments: readonly DirectoryDepartment[]): DirectoryDepartment[] {
  return [...new Map(departments.map((department) => [department.code, department])).values()]
    .filter(({ code, name }) => code && name)
    .sort((left, right) => left.code.localeCompare(right.code))
}
