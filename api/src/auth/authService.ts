import type { IAttachmentStorage } from '../attachments/attachmentStorage.ts'
import type { DepartmentSyncService } from '../identity/departmentSyncService.ts'
import type { MemberDirectoryService } from '../identity/memberDirectoryService.ts'
import { isAccountEligible, orderedDepartments } from '../identity/identityProvider.ts'
import type { DirectoryAccount, DirectoryDepartment, IIdentityProvider } from '../identity/identityProvider.ts'
import type { DbMember, IDepartmentRepository, IMemberRepository } from '../repositories/interfaces.ts'
import { verifyPin } from './pinVerifier.ts'
import type { ISessionService } from './sessionService.ts'

const AVATAR_MIME_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_AVATAR_BYTES = 2 * 1024 * 1024

export interface UserProfile {
  readonly id: string
  readonly username: string
  readonly name: string
  readonly departments: readonly string[]
  readonly role: 'staff' | 'head'
  readonly isDepartmentHead: boolean
  readonly email?: string
  readonly avatarAttachmentId?: string
}

export interface AuthSuccessResult {
  readonly token: string
  readonly user: UserProfile
}

export interface AuthServiceOptions {
  readonly headGroupCode: string
  readonly directory?: MemberDirectoryService
}

// Projects a member onto the fields a signed-in client may see
export function toUserProfile(member: DbMember): UserProfile {
  return {
    id: member.id,
    username: member.username,
    name: member.name,
    departments: member.departments,
    role: member.role,
    isDepartmentHead: member.isDepartmentHead,
    email: member.email,
    avatarAttachmentId: member.avatarAttachmentId,
  }
}

export class AuthenticationError extends Error {
  constructor(message: string = 'Invalid username or password') {
    super(message)
    this.name = 'AuthenticationError'
  }
}

export class AccountLockedError extends Error {
  constructor(message: string = 'Account is locked. Contact your administrator.') {
    super(message)
    this.name = 'AccountLockedError'
  }
}

export class AccountNoDepartmentError extends Error {
  constructor(message: string = 'Tài khoản chưa được gán phòng ban.') {
    super(message)
    this.name = 'AccountNoDepartmentError'
  }
}

export class ProfileValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProfileValidationError'
  }
}

export class AuthService {
  constructor(
    private readonly memberRepo: IMemberRepository,
    private readonly sessionService: ISessionService,
    private readonly identityProvider: IIdentityProvider,
    private readonly departmentSync: DepartmentSyncService,
    private readonly departmentRepo: IDepartmentRepository,
    private readonly options: AuthServiceOptions,
    private readonly attachmentStorage?: IAttachmentStorage,
  ) {}

  // Signs in with the directory sale code and pin, then mirrors the account into the local member store
  async login(saleRaw: string, pinRaw: string): Promise<AuthSuccessResult> {
    const sale = typeof saleRaw === 'string' ? saleRaw.trim() : ''
    if (!sale || typeof pinRaw !== 'string' || !pinRaw) {
      throw new AuthenticationError()
    }

    const account = await this.resolveAccount(sale, pinRaw)
    const role = this.resolveRole(account)
    const departmentNames = await this.syncDepartments(account)
    const member = await this.upsertMember(account, role, departmentNames)

    const token = await this.sessionService.createSession({
      userId: member.id,
      username: member.username,
      name: member.name,
      departments: member.departments,
      role: member.role,
      isDepartmentHead: member.isDepartmentHead,
    })

    return { token, user: toUserProfile(member) }
  }

  // Finds the single directory record whose pin matches; ambiguity or a lock never reveals which pin was close
  private async resolveAccount(sale: string, pin: string): Promise<DirectoryAccount> {
    const candidates = await this.identityProvider.findAccountsBySale(sale)
    const pinMatches: DirectoryAccount[] = []
    for (const candidate of candidates) {
      if (await verifyPin(pin, candidate.pin)) pinMatches.push(candidate)
    }
    if (pinMatches.length === 0) {
      throw new AuthenticationError()
    }

    const eligible = pinMatches.filter(isAccountEligible)
    if (eligible.length === 0) {
      throw new AccountLockedError()
    }
    if (eligible.length > 1) {
      throw new AuthenticationError()
    }
    return eligible[0]
  }

  // Membership of the head group makes a Department Head; every other eligible account is Staff
  private resolveRole(account: DirectoryAccount): 'staff' | 'head' {
    return account.groupCodes.includes(this.options.headGroupCode) ? 'head' : 'staff'
  }

  // Every directory department is kept, ordered by directory code so the first one is a stable primary department
  private resolveDepartments(account: DirectoryAccount): DirectoryDepartment[] {
    const departments = orderedDepartments(account.departments)
    if (departments.length === 0) {
      throw new AccountNoDepartmentError()
    }
    return departments
  }

  // Makes sure each department exists locally and returns their names in primary-first order
  private async syncDepartments(account: DirectoryAccount): Promise<string[]> {
    return this.departmentSync.ensureDepartments(this.resolveDepartments(account))
  }

  // Directory data wins; only the locally chosen avatar and creation time are carried over
  private async upsertMember(account: DirectoryAccount, role: 'staff' | 'head', departments: string[]): Promise<DbMember> {
    const username = account.sale.toLowerCase()
    const existing = await this.memberRepo.findById(account.id)

    // Demo accounts retain their original one-member-per-sale behavior.
    const staleHolder = this.options.directory ? null : await this.memberRepo.findByUsername(username)
    if (staleHolder && staleHolder.id !== account.id) {
      await this.memberRepo.delete(staleHolder.id)
    }

    const member: DbMember = {
      id: account.id,
      username,
      name: account.name,
      departments,
      role,
      isDepartmentHead: role === 'head',
      isActive: true,
      email: account.email?.toLowerCase(),
      avatarAttachmentId: existing?.avatarAttachmentId,
      createdAt: existing?.createdAt ?? new Date(),
      updatedAt: new Date(),
    }
    await this.memberRepo.save(member)
    return member
  }

  // Retrieves member profile by identifier
  async getMember(userId: string): Promise<DbMember | null> {
    return await this.memberRepo.findById(userId)
  }

  // Sets or clears the profile picture; the image must already be uploaded as a small passive image attachment
  async updateAvatar(userId: string, attachmentId: string | null): Promise<DbMember> {
    const member = await this.memberRepo.findById(userId)
    if (!member) {
      throw new AuthenticationError('User not found.')
    }

    if (attachmentId !== null) {
      await this.assertUsableAvatar(attachmentId)
    }

    const updated: DbMember = { ...member, avatarAttachmentId: attachmentId ?? undefined, updatedAt: new Date() }
    await this.memberRepo.save(updated)
    return updated
  }

  private async assertUsableAvatar(attachmentId: string): Promise<void> {
    if (!this.attachmentStorage) {
      throw new Error('Attachment storage is not configured for avatar updates.')
    }
    const stored = await this.attachmentStorage.find(attachmentId)
    if (!stored) {
      throw new ProfileValidationError('Ảnh đại diện không tồn tại. Vui lòng tải ảnh lên lại.')
    }
    if (!AVATAR_MIME_TYPES.includes(stored.mimeType)) {
      throw new ProfileValidationError('Ảnh đại diện phải là tệp PNG, JPEG, WebP hoặc GIF.')
    }
    if (stored.sizeBytes > MAX_AVATAR_BYTES) {
      throw new ProfileValidationError('Ảnh đại diện không được vượt quá 2 MB.')
    }
  }

  async logout(token: string): Promise<void> {
    await this.sessionService.destroySession(token)
  }

  // Exposes the departments known to the app for pickers and filters
  async getDepartments(): Promise<string[]> {
    const snapshot = await this.options.directory?.snapshot()
    return snapshot ? snapshot.departments.map(({ name }) => name) : this.departmentRepo.findAll()
  }
}
