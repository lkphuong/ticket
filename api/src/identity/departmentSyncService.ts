import { deriveDepartmentCodePrefix } from '@vtdesk/domain'
import type { DepartmentWithPrefix, IDepartmentRepository } from '../repositories/interfaces.ts'
import type { DirectoryDepartment, IIdentityProvider } from './identityProvider.ts'

const CODE_PREFIX_PATTERN = /^[A-Z0-9]{2,8}$/
const DIRECTORY_D_STROKE = /[ÐĐđð]/g

// Turns a directory department code into a ticket code prefix, falling back to the name initials
export function resolveCodePrefix(department: DirectoryDepartment): string {
  const fromCode = department.code
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(DIRECTORY_D_STROKE, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  if (CODE_PREFIX_PATTERN.test(fromCode)) return fromCode
  const fromName = deriveDepartmentCodePrefix(department.name)
  return CODE_PREFIX_PATTERN.test(fromName) ? fromName : `D${fromCode}`.slice(0, 8).padEnd(2, '0')
}

// Mirrors the corporate department list into the local store; the directory name is the key tickets reference
export class DepartmentSyncService {
  constructor(
    private readonly departments: IDepartmentRepository,
    private readonly identityProvider: IIdentityProvider,
  ) {}

  // Copies every department in operation; run at startup so pickers and reports list the full company
  async syncAll(): Promise<void> {
    await this.ensureDepartments(await this.identityProvider.listDepartments())
  }

  async ensureDepartment(department: DirectoryDepartment): Promise<string> {
    await this.ensureDepartments([department])
    return department.name
  }

  async ensureDepartments(directory: readonly DirectoryDepartment[]): Promise<string[]> {
    for (let attempt = 0; ; attempt++) {
      const existing = await this.departments.findAllWithPrefix()
      const names = new Set(existing.map(({ name }) => name))
      const prefixes = new Set(existing.map(({ codePrefix }) => codePrefix))
      const missing: DepartmentWithPrefix[] = []
      for (const department of directory) {
        if (names.has(department.name)) continue
        const codePrefix = this.pickFreePrefix(resolveCodePrefix(department), prefixes)
        missing.push({ name: department.name, codePrefix })
        names.add(department.name)
        prefixes.add(codePrefix)
      }
      try {
        if (missing.length) await this.departments.createMany(missing)
        return [...new Set(directory.map(({ name }) => name))]
      } catch (error) {
        if (attempt >= 4 || !(error && typeof error === 'object' && 'code' in error && error.code === 11000)) throw error
      }
    }
  }

  // Two departments must never share a ticket prefix, so a clash gets a numeric tail
  private pickFreePrefix(preferred: string, taken: ReadonlySet<string>): string {
    if (!taken.has(preferred)) return preferred
    for (let suffix = 2; suffix < 100; suffix++) {
      const candidate = `${preferred.slice(0, 8 - String(suffix).length)}${suffix}`
      if (!taken.has(candidate)) return candidate
    }
    throw new Error(`No free ticket code prefix is available for "${preferred}".`)
  }
}
