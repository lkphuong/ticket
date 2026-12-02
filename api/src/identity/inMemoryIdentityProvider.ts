import { isAccountEligible, orderedDepartments } from './identityProvider.ts'
import type { CorporateDirectory, DirectoryAccount, DirectoryDepartment, IIdentityProvider } from './identityProvider.ts'

// In-memory directory for isolated tests and local development without a corporate database
export class InMemoryIdentityProvider implements IIdentityProvider {
  private accounts: DirectoryAccount[]
  private departments: DirectoryDepartment[]

  constructor(accounts: readonly DirectoryAccount[] = [], departments: readonly DirectoryDepartment[] = []) {
    this.accounts = [...accounts]
    this.departments = [...departments]
  }

  async findAccountsBySale(sale: string): Promise<DirectoryAccount[]> {
    return this.accounts.filter((account) => account.sale === sale)
  }

  async listDepartments(): Promise<DirectoryDepartment[]> {
    return [...this.departments]
  }

  async readDirectory(headGroupCode: string): Promise<CorporateDirectory> {
    return {
      departments: await this.listDepartments(),
      people: this.accounts.filter(isAccountEligible).flatMap((account) => {
        const departments = orderedDepartments(account.departments).map(({ name }) => name)
        if (!departments.length) return []
        return [{ id: account.id, employeeCode: account.code, username: account.sale.toLowerCase(), name: account.name, departments, isDepartmentHead: account.groupCodes.includes(headGroupCode) }]
      }),
    }
  }

  // Replaces one account so a test can lock it, regroup it or move it to another department
  replaceAccount(id: string, change: Partial<DirectoryAccount>): void {
    this.accounts = this.accounts.map((account) => (account.id === id ? { ...account, ...change } : account))
  }

  addAccount(account: DirectoryAccount): void {
    this.accounts = [...this.accounts, account]
  }
}
