import type { IMemberRepository } from '../repositories/interfaces.ts'
import type { DirectoryDepartment, DirectoryPerson, IIdentityProvider } from './identityProvider.ts'

const DIRECTORY_TTL_MS = 60_000

export class DirectoryUnavailableError extends Error {}

interface DirectorySnapshot {
  readonly people: readonly DirectoryPerson[]
  readonly departments: readonly DirectoryDepartment[]
  readonly ambiguousUsernames: ReadonlySet<string>
  readonly byName: ReadonlyMap<string, DirectoryPerson>
  readonly headsByDepartment: ReadonlyMap<string, readonly DirectoryPerson[]>
  readonly byId: ReadonlyMap<string, DirectoryPerson>
}

export class MemberDirectoryService {
  private cached?: { snapshot: DirectorySnapshot; expiresAt: number }
  private loading?: Promise<DirectorySnapshot>

  constructor(
    private readonly identity: IIdentityProvider,
    private readonly members: IMemberRepository,
    private readonly headGroupCode: string,
    private readonly clock: () => number = Date.now,
  ) {}

  async snapshot(): Promise<DirectorySnapshot> {
    if (this.cached && this.clock() < this.cached.expiresAt) return this.cached.snapshot
    this.loading ??= this.identity.readDirectory(this.headGroupCode).then(({ people, departments }) => {
      const byId = new Map<string, DirectoryPerson>()
      const byName = new Map<string, DirectoryPerson>()
      const headsByDepartment = new Map<string, DirectoryPerson[]>()
      const usernames = new Set<string>()
      const ambiguousUsernames = new Set<string>()
      for (const person of people) {
        byId.set(person.id, person)
        if (!byName.has(person.name)) byName.set(person.name, person)
        if (usernames.has(person.username)) ambiguousUsernames.add(person.username)
        usernames.add(person.username)
        if (!person.isDepartmentHead) continue
        for (const department of person.departments) {
          const heads = headsByDepartment.get(department) ?? []
          heads.push(person)
          headsByDepartment.set(department, heads)
        }
      }
      const snapshot = { people, departments, ambiguousUsernames, byId, byName, headsByDepartment }
      this.cached = { snapshot, expiresAt: this.clock() + DIRECTORY_TTL_MS }
      return snapshot
    }).catch((error: unknown) => {
      throw new DirectoryUnavailableError('Không thể tải danh bạ nhân sự. Vui lòng thử lại.', { cause: error })
    }).finally(() => {
      this.loading = undefined
    })
    return this.loading
  }

  async list() {
    const { people } = await this.snapshot()
    const avatars = await this.members.findAvatarsByIds(people.map((person) => person.id))
    return people.map(({ id, employeeCode, username, name, departments, isDepartmentHead }) => ({
      id, employeeCode, username, name, departments, isDepartmentHead,
      role: isDepartmentHead ? 'head' as const : 'staff' as const,
      avatarAttachmentId: avatars.get(id),
    }))
  }
}
