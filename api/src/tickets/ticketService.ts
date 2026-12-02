import { randomUUID } from 'node:crypto'
import {
  addDays,
  buildComment,
  buildTicket,
  canApproveResult,
  canCancel,
  canEditDueDate,
  canEditPriority,
  canTransition,
  canViewTicket,
  belongsToDepartment,
  deriveDepartmentCodePrefix,
  isActiveTicket,
  isAssignee,
  isRequester,
  resolveActorDepartment,
  REOPEN_MAX_DAYS,
  STATUS_LABELS,
  validateNewTicket,
} from '@vtdesk/domain'
import type {
  Department,
  NewTicketInput,
  Ticket,
  TicketActor,
  TicketComment,
  TicketPriority,
  TicketStatus,
  Viewer,
} from '@vtdesk/domain'
import type { DepartmentSyncService } from '../identity/departmentSyncService.ts'
import type { MemberDirectoryService } from '../identity/memberDirectoryService.ts'
import type { ITicketStore } from '../repositories/interfaces.ts'
import type { NotificationService, TicketDomainEvent } from '../notifications/notificationService.ts'
import { ATTACHMENT_ID_PATTERN } from '../attachments/attachmentStorage.ts'
import { assertWithinTicketLimits } from './ticketLimits.ts'

export interface CreateTicketInput {
  readonly title: string
  readonly description: string
  readonly purpose: string
  readonly expectedResult: string
  readonly priority: TicketPriority
  readonly fromDepartment?: string
  readonly toDepartment: string
  readonly dueDate?: string
  readonly attachments?: Array<{
    readonly name: string
    readonly size?: number
    readonly sizeKb?: number
    readonly id?: string
    readonly mimeType?: string
  }>
}

export interface TicketCreator {
  readonly userId?: string
  readonly username: string
  readonly name: string
  readonly departments: readonly string[]
  readonly role: 'staff' | 'head'
  readonly isDepartmentHead: boolean
}

export class TicketNotFoundError extends Error {
  constructor(message: string = 'Ticket không tồn tại hoặc không thể truy cập.') {
    super(message)
    this.name = 'TicketNotFoundError'
  }
}

export class TicketAuthorizationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TicketAuthorizationError'
  }
}

export class TicketValidationError extends Error {
  readonly errors: Record<string, string>

  constructor(message: string, errors: Record<string, string>) {
    super(message)
    this.name = 'TicketValidationError'
    this.errors = errors
  }
}

const BYTES_PER_KB = 1024

// Projects the acting member onto the domain viewer used by permission and validation rules
function toViewer(creator: TicketCreator): Viewer {
  return {
    id: creator.userId,
    name: creator.name,
    departments: [...creator.departments] as Department[],
    isDepartmentHead: creator.isDepartmentHead,
    role: creator.role,
  }
}

// Records the department the ticket ties the actor to, since a member may belong to several
function toActor(ticket: Ticket, creator: TicketCreator): TicketActor {
  return { name: creator.name, department: resolveActorDepartment(ticket, toViewer(creator)) }
}

// A member of one department needs no choice; a member of several must state which one is sending
function resolveSendingDepartment(requested: string | undefined, creator: TicketCreator): string {
  const trimmed = requested?.trim() ?? ''
  if (trimmed) return trimmed
  return creator.departments.length === 1 ? creator.departments[0] : ''
}

// Converts a client-supplied attachment into the domain shape, rejecting references that cannot be uploaded files
function normalizeAttachment(att: NonNullable<CreateTicketInput['attachments']>[number]) {
  if (att.id !== undefined && !ATTACHMENT_ID_PATTERN.test(att.id)) {
    throw new TicketValidationError('Tệp đính kèm không hợp lệ.', { attachments: 'Tệp đính kèm không hợp lệ.' })
  }
  return {
    name: att.name,
    sizeKb: att.sizeKb ?? (att.size ? Math.round(att.size / BYTES_PER_KB) : 0),
    ...(att.id && { id: att.id }),
    ...(att.mimeType && { mimeType: att.mimeType }),
  }
}

// Lightweight promise chain mutex preventing race conditions during concurrent ID allocation
class AsyncMutex {
  private queue = Promise.resolve()

  runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn)
    this.queue = next.then(() => {}, () => {})
    return next
  }
}

const DEFAULT_SLA_HOURS: Record<string, number> = {
  urgent: 4,
  high: 24,
  medium: 72,
  low: 120,
}

// Core business service governing ticket lifecycle actions
export class TicketService {
  private readonly mutex = new AsyncMutex()

  constructor(
    private readonly store: ITicketStore,
    private readonly clock: () => Date = () => new Date(),
    private readonly notificationService?: NotificationService,
    private readonly directory?: MemberDirectoryService,
    private readonly departmentSync?: DepartmentSyncService,
  ) {}

  // Dispatches domain notification events safely without failing caller transaction
  private async safeDispatch(event: TicketDomainEvent): Promise<void> {
    if (!this.notificationService) {
      return
    }
    try {
      await this.notificationService.dispatch(event)
    } catch (err: unknown) {
      // External notification failures must degrade gracefully to safeguard business transactions
      console.error('Notification dispatch failed for event:', event.type, err)
    }
  }

  // Persists a modified ticket after confirming its embedded comments and history stay within the soft limits
  private async saveWithinLimits(ticket: Ticket): Promise<void> {
    assertWithinTicketLimits(ticket)
    await this.store.tickets.save(ticket)
  }

  // Creates a validated work ticket and safely allocates an incremental sequential ID
  async createTicket(input: CreateTicketInput, creator: TicketCreator): Promise<Ticket> {
    const now = this.clock()
    const domainViewer = toViewer(creator)

    // 1. Resolve default due date from SLA if not explicitly provided
    let resolvedDueDate = input.dueDate?.trim() || ''
    if (!resolvedDueDate) {
      const sla = await this.store.slas.findByPriority(input.priority)
      const hours = sla?.resolutionHours ?? DEFAULT_SLA_HOURS[input.priority] ?? 72
      // Project forward in time by SLA resolution hours
      const targetTime = new Date(now.getTime() + hours * 3600 * 1000)
      resolvedDueDate = targetTime.toISOString().slice(0, 10)
    }

    const domainInput: NewTicketInput = {
      title: input.title ?? '',
      description: input.description ?? '',
      purpose: input.purpose ?? '',
      expectedResult: input.expectedResult ?? '',
      priority: input.priority,
      fromDepartment: resolveSendingDepartment(input.fromDepartment, creator) as Department,
      toDepartment: (input.toDepartment ?? '') as Department,
      dueDate: resolvedDueDate,
      attachments: (input.attachments ?? []).map(normalizeAttachment),
    }

    // 2. Run pure domain validation rules
    const errors = validateNewTicket(domainInput, domainViewer, now)
    if (Object.keys(errors).length > 0) {
      throw new TicketValidationError('Dữ liệu yêu cầu không hợp lệ.', errors as Record<string, string>)
    }

    const snapshot = await this.directory?.snapshot()
    const destination = snapshot?.departments.find(({ name }) => name === domainInput.toDepartment)
    if (snapshot && !destination) {
      throw new TicketValidationError('Phòng ban tiếp nhận không còn hoạt động.', {
        toDepartment: 'Vui lòng chọn phòng ban tiếp nhận đang hoạt động.',
      })
    }

    // 3. Guarantee atomic ID assignment under concurrent load
    const createdTicket = await this.mutex.runExclusive(async () => {
      let codePrefix = await this.store.departments.findCodePrefix(domainInput.toDepartment)
      if (!codePrefix && destination && this.departmentSync) {
        await this.departmentSync.ensureDepartment(destination)
        codePrefix = await this.store.departments.findCodePrefix(destination.name)
      }
      codePrefix ??= deriveDepartmentCodePrefix(domainInput.toDepartment)
      const code = await this.store.tickets.allocateCode(codePrefix, now)
      const newTicket = buildTicket(domainInput, domainViewer, { id: randomUUID(), code }, now)
      if (creator.userId) newTicket.requesterId = creator.userId
      await this.store.tickets.save(newTicket)
      return newTicket
    })

    await this.safeDispatch({
      type: 'ticket_created',
      ticket: createdTicket,
      actorUsername: creator.username,
      actorId: creator.userId,
    })

    return createdTicket
  }

  // Assigns a specialist from the receiving department to handle the ticket
  async assignTicket(ticketId: string, selection: { assigneeId?: string; assigneeName?: string } | string, creator: TicketCreator): Promise<Ticket> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    // 1. Enforce receiving department head authority
    if (creator.role !== 'head' || !creator.isDepartmentHead || !belongsToDepartment(creator, ticket.toDepartment)) {
      throw new TicketAuthorizationError('Chỉ Trưởng phòng của phòng tiếp nhận mới được phân công Ticket.')
    }

    // 2. Validate ticket lifecycle state: only active tickets may be assigned
    if (!isActiveTicket(ticket)) {
      throw new TicketValidationError('Chỉ phân công được yêu cầu còn hoạt động.', {
        status: 'Yêu cầu không còn hoạt động.',
      })
    }

    // 3. Ensure designated assignee is an active member belonging to the receiving department
    const { assigneeId, assigneeName: requestedName } = typeof selection === 'string' ? { assigneeName: selection } : selection
    const directory = await this.directory?.snapshot()
    const targetById = assigneeId && (directory
      ? directory.byId.get(assigneeId)
      : await this.store.members.findById(assigneeId))
    const candidates = assigneeId
      ? targetById && (!('isActive' in targetById) || targetById.isActive) ? [targetById] : []
      : directory?.people.filter((member) => member.name === requestedName)
        ?? (await this.store.members.findByNames(requestedName ? [requestedName] : [])).filter((member) => member.isActive)
    const matches = candidates.filter((member) => belongsToDepartment(member, ticket.toDepartment))
    const targetMember = matches.length === 1 ? matches[0] : undefined
    if (!targetMember) {
      throw new TicketValidationError('Người được giao phải là thành viên đang hoạt động của phòng tiếp nhận.', {
        assigneeName: 'Người được giao không thuộc phòng tiếp nhận hoặc đã bị khóa.',
      })
    }

    const now = this.clock()
    const timestamp = now.toISOString()
    const actor = toActor(ticket, creator)

    // 4. Record handoff or initial assignment in history
    const assigneeName = targetMember.name
    const history = ticket.assignmentHistory ? [...ticket.assignmentHistory] : []
    const assignmentEntry = ticket.assigneeName
      ? { from: ticket.assigneeName, to: assigneeName, at: timestamp, actor }
      : { to: assigneeName, at: timestamp, actor }
    history.push(assignmentEntry)

    // 5. Transition newly assigned tickets from "open" to "in_progress"
    const nextStatus = ticket.status === 'open' ? 'in_progress' : ticket.status
    const statusHistory = ticket.statusHistory ? [...ticket.statusHistory] : []
    if (ticket.status === 'open') {
      statusHistory.push({ status: 'in_progress', at: timestamp, actor })
    }

    const updatedTicket: Ticket = {
      ...ticket,
      assigneeName,
      assigneeId: targetMember.id,
      status: nextStatus,
      assignmentHistory: history,
      statusHistory,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)

    await this.safeDispatch({
      type: 'ticket_assigned',
      ticket: updatedTicket,
      actorUsername: creator.username,
      actorId: creator.userId,
    })

    return updatedTicket
  }

  // Updates priority level of an active ticket
  async updatePriority(ticketId: string, priority: TicketPriority, creator: TicketCreator): Promise<Ticket> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    if (!['low', 'medium', 'high', 'urgent'].includes(priority)) {
      throw new TicketValidationError('Mức ưu tiên không hợp lệ.', {
        priority: 'Vui lòng chọn mức ưu tiên hợp lệ.',
      })
    }

    const viewer = toViewer(creator)

    if (!canEditPriority(ticket, viewer)) {
      throw new TicketAuthorizationError('Bạn không có quyền thay đổi mức ưu tiên cho Ticket này.')
    }

    if (!isActiveTicket(ticket)) {
      throw new TicketValidationError('Chỉ đổi được mức ưu tiên của yêu cầu còn hoạt động.', {
        status: 'Yêu cầu không còn hoạt động.',
      })
    }

    const timestamp = this.clock().toISOString()
    const updatedTicket: Ticket = {
      ...ticket,
      priority,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)
    return updatedTicket
  }

  // Updates resolution deadline of an active ticket
  async updateDueDate(ticketId: string, dueDate: string, creator: TicketCreator): Promise<Ticket> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    const viewer = toViewer(creator)

    if (!canEditDueDate(ticket, viewer)) {
      throw new TicketAuthorizationError('Bạn không có quyền thay đổi hạn chót cho Ticket này.')
    }

    if (!isActiveTicket(ticket)) {
      throw new TicketValidationError('Chỉ đổi được hạn chót của yêu cầu còn hoạt động.', {
        status: 'Yêu cầu không còn hoạt động.',
      })
    }

    const now = this.clock()
    const todayIso = now.toISOString().slice(0, 10)
    const normalizedDueDate = dueDate?.trim()

    if (!normalizedDueDate) {
      throw new TicketValidationError('Vui lòng chọn hạn chót mới.', {
        dueDate: 'Hạn chót không được để trống.',
      })
    }

    if (normalizedDueDate < todayIso) {
      throw new TicketValidationError('Hạn chót mới không được ở quá khứ.', {
        dueDate: 'Hạn chót mới không được ở quá khứ.',
      })
    }

    const timestamp = now.toISOString()
    const updatedTicket: Ticket = {
      ...ticket,
      dueDate: normalizedDueDate,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)
    return updatedTicket
  }

  // Updates the progress status of a ticket (Assigned Specialist only)
  async updateProgress(
    ticketId: string,
    targetStatus: TicketStatus,
    creator: TicketCreator,
    questionOrReason?: string,
  ): Promise<Ticket> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    // 1. Only assigned specialist may update progress
    if (!isAssignee(ticket, toViewer(creator))) {
      throw new TicketAuthorizationError('Chỉ Chuyên viên được giao mới được cập nhật tiến độ Ticket.')
    }

    // 2. Reject modifications to inactive tickets
    if (!isActiveTicket(ticket)) {
      throw new TicketValidationError('Chỉ cập nhật tiến độ cho yêu cầu còn hoạt động.', {
        status: 'Yêu cầu không còn hoạt động.',
      })
    }

    // 3. Prohibit direct transition to closed via progress update
    if (targetStatus === 'closed') {
      throw new TicketValidationError('Không thể đóng yêu cầu trực tiếp qua cập nhật tiến độ.', {
        status: 'Không thể chuyển trực tiếp sang trạng thái Đã đóng.',
      })
    }

    // 3b. Pending approval is reached only through the requester's confirmation
    if (targetStatus === 'pending_approval') {
      throw new TicketValidationError('Chỉ người gửi mới đưa được yêu cầu sang "Chờ duyệt" bằng cách nghiệm thu.', {
        status: 'Không thể chuyển trực tiếp sang trạng thái Chờ duyệt.',
      })
    }

    // 4. Validate lifecycle transition correctness
    if (targetStatus === ticket.status) {
      return ticket
    }

    if (!canTransition(ticket.status, targetStatus)) {
      const fromLabel = STATUS_LABELS[ticket.status] || ticket.status
      const toLabel = STATUS_LABELS[targetStatus] || targetStatus
      throw new TicketValidationError(
        `Không thể chuyển yêu cầu từ trạng thái "${fromLabel}" sang "${toLabel}".`,
        { status: `Không thể chuyển yêu cầu từ trạng thái "${fromLabel}" sang "${toLabel}".` },
      )
    }

    const now = this.clock()
    const timestamp = now.toISOString()
    const actor = toActor(ticket, creator)
    const statusHistory = ticket.statusHistory ? [...ticket.statusHistory] : []

    let updatedDueDate = ticket.dueDate

    // 5. If resuming from waiting, extend SLA due date by calendar days spent in pause
    if (ticket.status === 'waiting' && updatedDueDate) {
      const waitingEntry = statusHistory.findLast((h) => h.status === 'waiting')
      if (waitingEntry) {
        const waitDate = waitingEntry.at.slice(0, 10)
        const resumeDate = timestamp.slice(0, 10)
        const waitMs = new Date(`${waitDate}T00:00:00.000Z`).getTime()
        const resumeMs = new Date(`${resumeDate}T00:00:00.000Z`).getTime()
        const pausedDays = Math.max(0, Math.round((resumeMs - waitMs) / 86400000))
        if (pausedDays > 0) {
          updatedDueDate = addDays(updatedDueDate, pausedDays)
        }
      }
    }

    // 6. Record status history entry with reason or question
    statusHistory.push({
      status: targetStatus,
      at: timestamp,
      reason: questionOrReason?.trim() || undefined,
      actor,
    })

    const updatedTicket: Ticket = {
      ...ticket,
      status: targetStatus,
      dueDate: updatedDueDate,
      statusHistory,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)

    if (targetStatus === 'waiting') {
      await this.safeDispatch({
        type: 'status_waiting',
        ticket: updatedTicket,
        actorUsername: creator.username,
        actorId: creator.userId,
        reason: questionOrReason,
      })
    } else if (targetStatus === 'resolved') {
      await this.safeDispatch({
        type: 'status_resolved',
        ticket: updatedTicket,
        actorUsername: creator.username,
        actorId: creator.userId,
      })
    }

    return updatedTicket
  }

  // Appends a comment with optional attachments to the ticket discussion
  async addComment(
    ticketId: string,
    body: string,
    creator: TicketCreator,
    attachments: CreateTicketInput['attachments'] = [],
  ): Promise<{ comment: TicketComment; ticket: Ticket }> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    const domainViewer = toViewer(creator)

    // 1. Enforce visibility boundary: users cannot comment on inaccessible tickets
    if (!canViewTicket(ticket, domainViewer)) {
      throw new TicketNotFoundError()
    }

    // 2. Reject comments on closed tickets
    if (ticket.status === 'closed') {
      throw new TicketValidationError('Yêu cầu đã đóng, không thể thêm trao đổi. Hãy mở lại yêu cầu trước.', {
        status: 'Yêu cầu đã đóng, không thể thêm trao đổi. Hãy mở lại yêu cầu trước.',
      })
    }

    const trimmedBody = body?.trim()
    if (!trimmedBody) {
      throw new TicketValidationError('Vui lòng nhập nội dung bình luận.', {
        body: 'Vui lòng nhập nội dung bình luận.',
      })
    }

    const now = this.clock()
    const timestamp = now.toISOString()
    const parsedAttachments = attachments.map(normalizeAttachment)

    const comment = buildComment(trimmedBody, creator.name, resolveActorDepartment(ticket, domainViewer), now, parsedAttachments)

    const comments = [...ticket.comments, comment]
    let nextStatus = ticket.status
    const statusHistory = ticket.statusHistory ? [...ticket.statusHistory] : []
    let updatedDueDate = ticket.dueDate

    // 3. If requester replies while ticket is waiting for feedback, transition back to in_progress
    if (ticket.status === 'waiting' && isRequester(ticket, domainViewer)) {
      nextStatus = 'in_progress'

      // Calculate calendar days paused and postpone due date
      if (updatedDueDate) {
        const waitingEntry = statusHistory.findLast((h) => h.status === 'waiting')
        if (waitingEntry) {
          const waitDate = waitingEntry.at.slice(0, 10)
          const resumeDate = timestamp.slice(0, 10)
          const waitMs = new Date(`${waitDate}T00:00:00.000Z`).getTime()
          const resumeMs = new Date(`${resumeDate}T00:00:00.000Z`).getTime()
          const pausedDays = Math.max(0, Math.round((resumeMs - waitMs) / 86400000))
          if (pausedDays > 0) {
            updatedDueDate = addDays(updatedDueDate, pausedDays)
          }
        }
      }

      const actor = toActor(ticket, creator)
      statusHistory.push({
        status: 'in_progress',
        at: timestamp,
        actor,
      })
    }

    const updatedTicket: Ticket = {
      ...ticket,
      status: nextStatus,
      dueDate: updatedDueDate,
      comments,
      statusHistory,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)

    await this.safeDispatch({
      type: 'comment_added',
      ticket: updatedTicket,
      commentAuthorUsername: creator.username,
      actorId: creator.userId,
      body: comment.body,
    })

    return { comment, ticket: updatedTicket }
  }

  // First acceptance step: the requester confirms the result with a CSAT rating, then the requesting head must approve
  async confirmTicket(
    ticketId: string,
    rating: number,
    feedback: string | undefined,
    creator: TicketCreator,
  ): Promise<Ticket> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    // 1. Only original requester may confirm resolution
    if (!isRequester(ticket, toViewer(creator))) {
      throw new TicketAuthorizationError('Chỉ người gửi yêu cầu mới có quyền nghiệm thu.')
    }

    // 2. Only tickets in resolved status can be confirmed
    if (ticket.status !== 'resolved') {
      throw new TicketValidationError('Chỉ nghiệm thu được yêu cầu ở trạng thái "Đã xử lý".', {
        status: 'Chỉ nghiệm thu được yêu cầu ở trạng thái "Đã xử lý".',
      })
    }

    // 3. Validate CSAT rating integer boundaries between 1 and 5
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new TicketValidationError('Điểm đánh giá phải là số nguyên từ 1 đến 5.', {
        rating: 'Điểm đánh giá phải là số nguyên từ 1 đến 5.',
      })
    }

    const now = this.clock()
    const timestamp = now.toISOString()
    const actor = toActor(ticket, creator)
    const statusHistory = ticket.statusHistory ? [...ticket.statusHistory] : []

    statusHistory.push({
      status: 'pending_approval',
      at: timestamp,
      actor,
    })

    const updatedTicket: Ticket = {
      ...ticket,
      status: 'pending_approval',
      rating,
      feedback: feedback?.trim() || undefined,
      statusHistory,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)

    await this.safeDispatch({
      type: 'result_confirmed',
      ticket: updatedTicket,
      actorUsername: creator.username,
      actorId: creator.userId,
      rating,
    })

    return updatedTicket
  }

  // Second acceptance step: the head of the requesting department approves the confirmed result and closes the ticket
  async approveTicket(ticketId: string, creator: TicketCreator): Promise<Ticket> {
    const ticket = await this.requirePendingApproval(ticketId, creator, 'duyệt nghiệm thu')

    const timestamp = this.clock().toISOString()
    const actor = toActor(ticket, creator)
    const statusHistory = [...(ticket.statusHistory ?? []), { status: 'closed' as const, at: timestamp, actor }]

    const updatedTicket: Ticket = { ...ticket, status: 'closed', statusHistory, updatedAt: timestamp }

    await this.saveWithinLimits(updatedTicket)

    await this.safeDispatch({
      type: 'result_approved',
      ticket: updatedTicket,
      actorUsername: creator.username,
      actorId: creator.userId,
    })

    return updatedTicket
  }

  // The requesting head refuses the confirmed result; the ticket returns to in_progress and the rating is discarded
  async rejectApproval(ticketId: string, reason: string, creator: TicketCreator): Promise<Ticket> {
    const ticket = await this.requirePendingApproval(ticketId, creator, 'từ chối duyệt nghiệm thu')

    const trimmedReason = reason?.trim()
    if (!trimmedReason) {
      throw new TicketValidationError('Vui lòng nhập lý do từ chối duyệt nghiệm thu.', {
        reason: 'Vui lòng nhập lý do từ chối duyệt nghiệm thu.',
      })
    }

    const timestamp = this.clock().toISOString()
    const actor = toActor(ticket, creator)
    const statusHistory = [
      ...(ticket.statusHistory ?? []),
      { status: 'in_progress' as const, at: timestamp, reason: trimmedReason, actor },
    ]

    const updatedTicket: Ticket = {
      ...ticket,
      status: 'in_progress',
      rating: undefined,
      feedback: undefined,
      statusHistory,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)

    await this.safeDispatch({
      type: 'approval_rejected',
      ticket: updatedTicket,
      actorUsername: creator.username,
      actorId: creator.userId,
      reason: trimmedReason,
    })

    return updatedTicket
  }

  // Loads a ticket awaiting approval and checks the actor is the head of the requesting department
  private async requirePendingApproval(ticketId: string, creator: TicketCreator, actionLabel: string): Promise<Ticket> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    const viewer: Viewer = { ...toViewer(creator), isDepartmentHead: creator.role === 'head' && creator.isDepartmentHead }

    // Authority is checked before state so outsiders learn nothing about the ticket's progress
    if (!viewer.isDepartmentHead || !belongsToDepartment(viewer, ticket.fromDepartment)) {
      throw new TicketAuthorizationError(`Chỉ Trưởng phòng của phòng gửi mới có quyền ${actionLabel}.`)
    }

    if (!canApproveResult(ticket, viewer)) {
      throw new TicketValidationError('Chỉ xử lý được yêu cầu ở trạng thái "Chờ duyệt".', {
        status: 'Chỉ xử lý được yêu cầu ở trạng thái "Chờ duyệt".',
      })
    }

    return ticket
  }

  // Returns a resolved ticket back to in_progress for rework while preserving assignee and history
  async reworkTicket(ticketId: string, reason: string, creator: TicketCreator): Promise<Ticket> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    // 1. Only original requester may request rework
    if (!isRequester(ticket, toViewer(creator))) {
      throw new TicketAuthorizationError('Chỉ người gửi yêu cầu mới có quyền yêu cầu làm lại.')
    }

    // 2. Only resolved tickets can be marked for rework
    if (ticket.status !== 'resolved') {
      throw new TicketValidationError('Chỉ làm lại được yêu cầu ở trạng thái "Đã xử lý".', {
        status: 'Chỉ làm lại được yêu cầu ở trạng thái "Đã xử lý".',
      })
    }

    const trimmedReason = reason?.trim()
    if (!trimmedReason) {
      throw new TicketValidationError('Vui lòng nhập lý do làm lại yêu cầu.', {
        reason: 'Vui lòng nhập lý do làm lại yêu cầu.',
      })
    }

    const now = this.clock()
    const timestamp = now.toISOString()
    const actor = toActor(ticket, creator)
    const statusHistory = ticket.statusHistory ? [...ticket.statusHistory] : []

    statusHistory.push({
      status: 'in_progress',
      at: timestamp,
      reason: trimmedReason,
      actor,
    })

    const updatedTicket: Ticket = {
      ...ticket,
      status: 'in_progress',
      rating: undefined,
      feedback: undefined,
      statusHistory,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)

    await this.safeDispatch({
      type: 'ticket_rework',
      ticket: updatedTicket,
      actorUsername: creator.username,
      actorId: creator.userId,
      reason: trimmedReason,
    })

    return updatedTicket
  }

  // Reopens a closed ticket within allowable time limit while maintaining assignee and history
  async reopenTicket(ticketId: string, reason: string, creator: TicketCreator): Promise<Ticket> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    // 1. Only original requester may reopen closed tickets
    if (!isRequester(ticket, toViewer(creator))) {
      throw new TicketAuthorizationError('Chỉ người gửi yêu cầu mới có quyền mở lại.')
    }

    // 2. Cancelled tickets can never be reopened
    if (ticket.cancelReason) {
      throw new TicketValidationError('Yêu cầu đã bị hủy nên không thể mở lại. Hãy tạo yêu cầu mới.', {
        status: 'Yêu cầu đã bị hủy nên không thể mở lại.',
      })
    }

    // 3. Only normally closed tickets can be reopened
    if (ticket.status !== 'closed') {
      throw new TicketValidationError('Chỉ mở lại được yêu cầu ở trạng thái "Đã đóng".', {
        status: 'Chỉ mở lại được yêu cầu ở trạng thái "Đã đóng".',
      })
    }

    const now = this.clock()
    const timestamp = now.toISOString()

    // 4. Enforce strict calendar window limit
    const closedEntry = ticket.statusHistory?.findLast((h) => h.status === 'closed')
    const closedTime = closedEntry ? new Date(closedEntry.at).getTime() : new Date(ticket.updatedAt).getTime()
    const diffDays = (now.getTime() - closedTime) / (24 * 60 * 60 * 1000)

    if (diffDays > REOPEN_MAX_DAYS) {
      throw new TicketValidationError(
        `Đã quá thời hạn ${REOPEN_MAX_DAYS} ngày kể từ lúc đóng yêu cầu, không thể mở lại.`,
        { status: `Đã quá thời hạn ${REOPEN_MAX_DAYS} ngày kể từ lúc đóng yêu cầu, không thể mở lại.` },
      )
    }

    const trimmedReason = reason?.trim()
    if (!trimmedReason) {
      throw new TicketValidationError('Vui lòng nhập lý do mở lại yêu cầu.', {
        reason: 'Vui lòng nhập lý do mở lại yêu cầu.',
      })
    }

    const actor = toActor(ticket, creator)
    const statusHistory = ticket.statusHistory ? [...ticket.statusHistory] : []

    statusHistory.push({
      status: 'in_progress',
      at: timestamp,
      reason: trimmedReason,
      actor,
    })

    const updatedTicket: Ticket = {
      ...ticket,
      status: 'in_progress',
      rating: undefined,
      feedback: undefined,
      cancelReason: undefined,
      statusHistory,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)

    await this.safeDispatch({
      type: 'ticket_reopened',
      ticket: updatedTicket,
      actorUsername: creator.username,
      actorId: creator.userId,
      reason: trimmedReason,
    })

    return updatedTicket
  }

  // Cancels an active ticket with mandatory cancellation explanation
  async cancelTicket(ticketId: string, reason: string, creator: TicketCreator): Promise<Ticket> {
    const ticket = await this.store.tickets.findById(ticketId)
    if (!ticket) {
      throw new TicketNotFoundError()
    }

    const domainViewer = toViewer(creator)

    // 1. Only requester or receiving department head can cancel
    if (!canCancel(ticket, domainViewer)) {
      throw new TicketAuthorizationError('Bạn không có quyền hủy Ticket này.')
    }

    // 2. Reject cancellations on inactive tickets
    if (!isActiveTicket(ticket)) {
      throw new TicketValidationError('Chỉ hủy được yêu cầu còn hoạt động.', {
        status: 'Yêu cầu không còn hoạt động.',
      })
    }

    const trimmedReason = reason?.trim()
    if (!trimmedReason) {
      throw new TicketValidationError('Vui lòng nhập lý do hủy yêu cầu.', {
        reason: 'Vui lòng nhập lý do hủy yêu cầu.',
      })
    }

    const now = this.clock()
    const timestamp = now.toISOString()
    const actor = toActor(ticket, creator)
    const statusHistory = ticket.statusHistory ? [...ticket.statusHistory] : []

    statusHistory.push({
      status: 'closed',
      at: timestamp,
      reason: trimmedReason,
      actor,
    })

    const updatedTicket: Ticket = {
      ...ticket,
      status: 'closed',
      cancelReason: trimmedReason,
      statusHistory,
      updatedAt: timestamp,
    }

    await this.saveWithinLimits(updatedTicket)

    await this.safeDispatch({
      type: 'ticket_cancelled',
      ticket: updatedTicket,
      actorUsername: creator.username,
      actorId: creator.userId,
      reason: trimmedReason,
    })

    return updatedTicket
  }
}
