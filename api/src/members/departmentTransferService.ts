import { belongsToDepartment } from '@vtdesk/domain'
import type { MemberDirectoryService } from '../identity/memberDirectoryService.ts'
import type { SessionData } from '../auth/sessionService.ts'
import type { DbDepartmentTransfer, DbMember, ITicketStore } from '../repositories/interfaces.ts'
import type { NotificationService } from '../notifications/notificationService.ts'

export const TRANSFER_NOTIFICATION_TYPES = {
  requested: 'department_transfer_requested',
  approved: 'department_transfer_approved',
  rejected: 'department_transfer_rejected',
} as const

const MAX_REJECT_REASON_LENGTH = 500

export class DepartmentTransferError extends Error {
  constructor(
    message: string,
    readonly httpStatus: 400 | 403 | 404 | 409,
    readonly code: 'ValidationError' | 'Forbidden' | 'NotFound' | 'Conflict',
  ) {
    super(message)
    this.name = 'DepartmentTransferError'
  }
}

type TransferNotifier = Pick<NotificationService, 'notifyMembers'>

// Moves staff between departments once the head of the department they leave has agreed
export class DepartmentTransferService {
  constructor(
    private readonly store: ITicketStore,
    private readonly notifier?: TransferNotifier,
    private readonly clock: () => Date = () => new Date(),
    private readonly directory?: MemberDirectoryService,
  ) {}

  // Files a pending request for the viewer to leave one of their departments; only one request may wait at a time
  async requestTransfer(
    viewer: SessionData,
    toDepartmentRaw: unknown,
    fromDepartmentRaw?: unknown,
  ): Promise<DbDepartmentTransfer> {
    const member = { ...viewer, id: viewer.userId }
    if (member.role !== 'staff') {
      throw new DepartmentTransferError('Chỉ nhân viên mới có thể xin luân chuyển phòng ban.', 403, 'Forbidden')
    }

    const toDepartment = typeof toDepartmentRaw === 'string' ? toDepartmentRaw.trim() : ''
    if (!toDepartment) {
      throw new DepartmentTransferError('Vui lòng chọn phòng ban muốn chuyển đến.', 400, 'ValidationError')
    }
    if (belongsToDepartment(member, toDepartment)) {
      throw new DepartmentTransferError('Bạn đang thuộc phòng ban này.', 400, 'ValidationError')
    }
    const fromDepartment = this.resolveLeavingDepartment(member, fromDepartmentRaw)
    const snapshot = await this.directory?.snapshot()
    const departments = snapshot ? snapshot.departments.map(({ name }) => name) : await this.store.departments.findAll()
    if (!departments.includes(toDepartment)) {
      throw new DepartmentTransferError(`Phòng ban "${toDepartment}" không tồn tại.`, 400, 'ValidationError')
    }
    if (await this.store.departmentTransfers.findPendingByMember(member.id)) {
      throw new DepartmentTransferError('Bạn đã có một yêu cầu luân chuyển đang chờ duyệt.', 409, 'Conflict')
    }

    const transfer: DbDepartmentTransfer = {
      id: crypto.randomUUID(),
      memberId: member.id,
      username: member.username,
      memberName: member.name,
      fromDepartment,
      toDepartment,
      status: 'pending',
      requestedAt: this.clock(),
    }
    await this.store.departmentTransfers.save(transfer)

    const heads = await this.findHeads(fromDepartment)
    await this.notifier?.notifyMembers(
      TRANSFER_NOTIFICATION_TYPES.requested,
      heads.map((head) => ({
        username: head.username,
        memberId: head.id,
        title: 'Có yêu cầu luân chuyển phòng ban',
        body: `${member.name} xin chuyển từ phòng ${fromDepartment} sang phòng ${toDepartment}.`,
      })),
    )
    return transfer
  }

  // Returns the viewer's latest request so the UI can show whether it is waiting or was decided
  async getLatestRequest(viewer: SessionData): Promise<DbDepartmentTransfer | null> {
    return this.store.departmentTransfers.findLatestByMember(viewer.userId)
  }

  async cancelRequest(viewer: SessionData): Promise<void> {
    const pending = await this.store.departmentTransfers.findPendingByMember(viewer.userId)
    if (!pending) {
      throw new DepartmentTransferError('Không có yêu cầu luân chuyển nào đang chờ duyệt.', 404, 'NotFound')
    }
    await this.store.departmentTransfers.save({ ...pending, status: 'cancelled', decidedAt: this.clock() })
  }

  // Lists the requests the viewer may decide as head of the releasing department
  async listIncoming(viewer: SessionData): Promise<DbDepartmentTransfer[]> {
    const head = viewer
    if (!head.isDepartmentHead) {
      throw new DepartmentTransferError('Chỉ Trưởng phòng mới xem được yêu cầu luân chuyển.', 403, 'Forbidden')
    }
    return this.store.departmentTransfers.findPendingByFromDepartments(head.departments)
  }

  // Applies the move; the member must have no work in progress so tickets are never stranded in the old department
  async approve(viewer: SessionData, transferId: string): Promise<DbDepartmentTransfer> {
    const { head, transfer } = await this.loadDecidableTransfer(viewer, transferId)
    const localMember = await this.store.members.findById(transfer.memberId)
    const member = localMember && await this.resolveDirectoryMember(localMember)
    if (!member || !member.isActive) {
      throw new DepartmentTransferError('Nhân viên không còn hoạt động trong hệ thống.', 409, 'Conflict')
    }
    if (!belongsToDepartment(member, transfer.fromDepartment)) {
      throw new DepartmentTransferError('Nhân viên đã không còn thuộc phòng ban này.', 409, 'Conflict')
    }
    // Only work received by the department being left blocks the move; other departments keep their tickets
    const activeTickets = await this.store.tickets.countActiveForAssignee(member, transfer.fromDepartment)
    if (activeTickets > 0) {
      throw new DepartmentTransferError(
        `${member.name} đang phụ trách ${activeTickets} yêu cầu chưa xử lý xong. Hãy phân công lại trước khi duyệt luân chuyển.`,
        409,
        'Conflict',
      )
    }

    const now = this.clock()
    if (!this.directory) {
      await this.store.members.save({ ...member, departments: this.replaceDepartment(member.departments, transfer), updatedAt: now })
    }
    const decided: DbDepartmentTransfer = { ...transfer, status: 'approved', decidedAt: now, decidedByUsername: head.username }
    await this.store.departmentTransfers.save(decided)

    const destinationHeads = await this.findHeads(transfer.toDepartment)
    await this.notifier?.notifyMembers(TRANSFER_NOTIFICATION_TYPES.approved, [
      {
        username: member.username,
        memberId: member.id,
        title: 'Yêu cầu luân chuyển đã được duyệt',
        body: this.directory ? `Yêu cầu chuyển sang phòng ${transfer.toDepartment} đã được duyệt. Phòng ban và quyền sẽ đổi sau khi MSSQL được cập nhật.` : `Bạn đã chuyển sang phòng ${transfer.toDepartment}.`,
      },
      ...destinationHeads.map((destinationHead) => ({
        username: destinationHead.username,
        memberId: destinationHead.id,
        title: 'Có nhân viên mới chuyển đến phòng',
        body: this.directory ? `Yêu cầu của ${member.name} chuyển sang phòng ${transfer.toDepartment} đã được duyệt và chờ cập nhật MSSQL.` : `${member.name} đã chuyển từ phòng ${transfer.fromDepartment} sang phòng ${transfer.toDepartment}.`,
      })),
    ])
    return decided
  }

  async reject(viewer: SessionData, transferId: string, reasonRaw: unknown): Promise<DbDepartmentTransfer> {
    const reason = typeof reasonRaw === 'string' ? reasonRaw.trim() : ''
    if (!reason) {
      throw new DepartmentTransferError('Vui lòng nhập lý do từ chối.', 400, 'ValidationError')
    }
    if (reason.length > MAX_REJECT_REASON_LENGTH) {
      throw new DepartmentTransferError(`Lý do từ chối tối đa ${MAX_REJECT_REASON_LENGTH} ký tự.`, 400, 'ValidationError')
    }
    const { head, transfer } = await this.loadDecidableTransfer(viewer, transferId)

    const decided: DbDepartmentTransfer = {
      ...transfer,
      status: 'rejected',
      decidedAt: this.clock(),
      decidedByUsername: head.username,
      rejectReason: reason,
    }
    await this.store.departmentTransfers.save(decided)
    await this.notifier?.notifyMembers(TRANSFER_NOTIFICATION_TYPES.rejected, [
      {
        username: transfer.username,
        memberId: transfer.memberId,
        title: 'Yêu cầu luân chuyển bị từ chối',
        body: `Yêu cầu chuyển sang phòng ${transfer.toDepartment} bị từ chối. Lý do: ${reason}`,
      },
    ])
    return decided
  }

  // Resolves a pending request together with the head allowed to decide it
  private async loadDecidableTransfer(
    viewer: SessionData,
    transferId: string,
  ): Promise<{ head: SessionData; transfer: DbDepartmentTransfer }> {
    const head = viewer
    const transfer = await this.store.departmentTransfers.findById(transferId)
    if (!transfer) {
      throw new DepartmentTransferError('Không tìm thấy yêu cầu luân chuyển.', 404, 'NotFound')
    }
    if (!head.isDepartmentHead || !belongsToDepartment(head, transfer.fromDepartment)) {
      throw new DepartmentTransferError('Chỉ Trưởng phòng của phòng hiện tại mới được duyệt luân chuyển.', 403, 'Forbidden')
    }
    if (transfer.status !== 'pending') {
      throw new DepartmentTransferError('Yêu cầu luân chuyển này đã được xử lý.', 409, 'Conflict')
    }
    return { head, transfer }
  }

  private async resolveDirectoryMember(member: DbMember): Promise<DbMember> {
    if (!this.directory) return member
    const person = (await this.directory.snapshot()).byId.get(member.id)
    if (!person) return { ...member, isActive: false, departments: [], role: 'staff', isDepartmentHead: false }
    return { ...member, ...person, departments: [...person.departments], role: person.isDepartmentHead ? 'head' : 'staff' }
  }

  private async findHeads(department: string) {
    if (this.directory) return (await this.directory.snapshot()).headsByDepartment.get(department) ?? []
    const heads = await this.store.members.findHeads([department])
    return heads.filter((member) => member.isActive && member.isDepartmentHead)
  }

  // A member of one department needs no choice; a member of several must say which one they leave
  private resolveLeavingDepartment(member: Pick<SessionData, 'departments'>, fromDepartmentRaw: unknown): string {
    const requested = typeof fromDepartmentRaw === 'string' ? fromDepartmentRaw.trim() : ''
    if (!requested && member.departments.length === 1) return member.departments[0]
    if (!requested) {
      throw new DepartmentTransferError('Vui lòng chọn phòng ban bạn muốn rời.', 400, 'ValidationError')
    }
    if (!belongsToDepartment(member, requested)) {
      throw new DepartmentTransferError('Bạn không thuộc phòng ban muốn rời.', 400, 'ValidationError')
    }
    return requested
  }

  // Swaps the department being left for the destination while keeping the member's other departments
  private replaceDepartment(departments: readonly string[], transfer: DbDepartmentTransfer): string[] {
    const replaced = departments.map((department) => (department === transfer.fromDepartment ? transfer.toDepartment : department))
    return [...new Set(replaced)]
  }
}
