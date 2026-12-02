import type { Ticket } from '@vtdesk/domain'
import type { DirectoryPerson } from '../identity/identityProvider.ts'
import type { TicketDomainEvent } from './notificationService.ts'

export interface RecipientDraft {
  readonly username: string
  readonly memberId?: string
  readonly title: string
  readonly body: string
}

// Pre-loaded members so recipient resolution never touches the database
export interface MemberDirectory {
  findPerson(name: string, id?: string): DirectoryPerson | undefined
  // A department may have several heads, and one head may lead several departments
  findHeads(department: string): readonly DirectoryPerson[]
}

export interface DirectoryKeys {
  readonly names: string[]
  readonly ids: string[]
  readonly departments: string[]
}

// Lists the member names and department heads any of the events may notify, so they load in two queries
export function collectDirectoryKeys(events: readonly TicketDomainEvent[]): DirectoryKeys {
  const names = new Set<string>()
  const ids = new Set<string>()
  const departments = new Set<string>()
  for (const { ticket } of events) {
    if (ticket.requesterId) ids.add(ticket.requesterId)
    else names.add(ticket.requesterName)
    if (ticket.assigneeId) ids.add(ticket.assigneeId)
    else if (ticket.assigneeName) names.add(ticket.assigneeName)
    departments.add(ticket.toDepartment)
    departments.add(ticket.fromDepartment)
  }
  return { names: [...names], ids: [...ids], departments: [...departments] }
}

function isActor(person: DirectoryPerson, actor: { username?: string; id?: string }): boolean {
  return actor.id ? person.id === actor.id : person.username === actor.username
}

function describe(ticket: Ticket, suffix = ''): string {
  return `[${ticket.code}] ${ticket.title}${suffix}`
}

// Notifies the receiving heads and the assignee, skipping the actor and never addressing the same person twice
function headAndAssignee(
  ticket: Ticket,
  directory: MemberDirectory,
  actor: { username?: string; id?: string },
  title: string,
  body: string,
): RecipientDraft[] {
  const recipients: RecipientDraft[] = []
  const heads = directory.findHeads(ticket.toDepartment).filter((head) => !isActor(head, actor))
  for (const head of heads) recipients.push({ username: head.username, memberId: head.id, title, body })

  const assignee = ticket.assigneeName ? directory.findPerson(ticket.assigneeName, ticket.assigneeId) : undefined
  if (assignee && !isActor(assignee, actor) && !heads.some((head) => head.id === assignee.id)) {
    recipients.push({ username: assignee.username, memberId: assignee.id, title, body })
  }
  return recipients
}

function toRecipient(member: DirectoryPerson | undefined, actor: { username?: string; id?: string }, title: string, body: string): RecipientDraft[] {
  return toRecipients(member ? [member] : [], actor, title, body)
}

function toRecipients(members: readonly DirectoryPerson[], actor: { username?: string; id?: string }, title: string, body: string): RecipientDraft[] {
  return members
    .filter((member) => !isActor(member, actor))
    .map((member) => ({ username: member.username, memberId: member.id, title, body }))
}

function resolveCommentRecipients(
  event: Extract<TicketDomainEvent, { type: 'comment_added' }>,
  directory: MemberDirectory,
): RecipientDraft[] {
  const { ticket } = event
  const requester = directory.findPerson(ticket.requesterName, ticket.requesterId)
  const body = describe(ticket, `: ${event.body}`)
  // A reply from the requester goes to the handler; a comment from anyone else goes to the requester
  const actor = { username: event.commentAuthorUsername, id: event.actorId }
  if (requester && isActor(requester, actor)) {
    const assignee = ticket.assigneeName ? directory.findPerson(ticket.assigneeName, ticket.assigneeId) : undefined
    return toRecipient(assignee, actor, 'Người gửi đã phản hồi Ticket', body)
  }
  return toRecipient(requester, actor, 'Có trao đổi mới trên Ticket', body)
}

// Pure mapping from a domain event to the people who must be notified and what they read
export function resolveRecipients(event: TicketDomainEvent, directory: MemberDirectory): RecipientDraft[] {
  const { ticket } = event
  const actor = { username: 'actorUsername' in event ? event.actorUsername : undefined, id: event.actorId }
  switch (event.type) {
    case 'ticket_created':
      return toRecipients(
        directory.findHeads(ticket.toDepartment),
        actor,
        'Ticket mới gửi đến phòng',
        `[${ticket.code}] ${ticket.title} từ phòng ${ticket.fromDepartment} gửi đến phòng ${ticket.toDepartment}`,
      )
    case 'ticket_assigned': {
      const assignee = ticket.assigneeName ? directory.findPerson(ticket.assigneeName, ticket.assigneeId) : undefined
      return toRecipient(assignee, actor, 'Bạn được phân công xử lý Ticket', describe(ticket))
    }
    case 'status_waiting':
      return toRecipient(
        directory.findPerson(ticket.requesterName, ticket.requesterId),
        actor,
        'Yêu cầu cần phản hồi thông tin',
        describe(ticket, event.reason ? `: ${event.reason}` : ''),
      )
    case 'status_resolved':
      return toRecipient(
        directory.findPerson(ticket.requesterName, ticket.requesterId),
        actor,
        'Yêu cầu đã xử lý hoàn tất',
        `[${ticket.code}] ${ticket.title} đã hoàn thành, vui lòng nghiệm thu.`,
      )
    case 'comment_added':
      return resolveCommentRecipients(event, directory)
    case 'result_confirmed':
      return toRecipients(
        directory.findHeads(ticket.fromDepartment),
        actor,
        'Yêu cầu chờ bạn duyệt nghiệm thu',
        `[${ticket.code}] ${ticket.title} - Người gửi đánh giá: ${event.rating}/5 sao`,
      )
    case 'result_approved':
      return [
        ...headAndAssignee(ticket, directory, actor, 'Yêu cầu đã được nghiệm thu', describe(ticket)),
        ...toRecipient(
          directory.findPerson(ticket.requesterName, ticket.requesterId),
          actor,
          'Yêu cầu đã được Trưởng phòng duyệt nghiệm thu',
          describe(ticket),
        ),
      ]
    case 'approval_rejected':
      return [
        ...headAndAssignee(ticket, directory, actor, 'Yêu cầu bị từ chối duyệt nghiệm thu', describe(ticket, ` - Lý do: ${event.reason}`)),
        ...toRecipient(
          directory.findPerson(ticket.requesterName, ticket.requesterId),
          actor,
          'Trưởng phòng từ chối duyệt nghiệm thu',
          describe(ticket, ` - Lý do: ${event.reason}`),
        ),
      ]
    case 'ticket_rework':
      return headAndAssignee(ticket, directory, actor, 'Yêu cầu cần làm lại', describe(ticket, ` - Lý do: ${event.reason}`))
    case 'ticket_reopened':
      return headAndAssignee(ticket, directory, actor, 'Yêu cầu được mở lại', describe(ticket, ` - Lý do: ${event.reason}`))
    case 'ticket_cancelled':
      return [
        ...headAndAssignee(ticket, directory, actor, 'Yêu cầu đã bị hủy', describe(ticket, ` - Lý do: ${event.reason}`)),
        ...toRecipient(
          directory.findPerson(ticket.requesterName, ticket.requesterId),
          actor,
          'Yêu cầu đã bị từ chối / hủy',
          describe(ticket, ` - Lý do: ${event.reason}`),
        ),
      ]
    case 'deadline_impending':
      return headAndAssignee(
        ticket,
        directory,
        actor,
        'Ticket sắp đến hạn',
        describe(ticket, ` còn 1 ngày đến hạn xử lý (${ticket.dueDate})`),
      )
    case 'deadline_overdue':
      return headAndAssignee(
        ticket,
        directory,
        actor,
        'Ticket đã quá hạn',
        describe(ticket, ` đã quá hạn xử lý (${ticket.dueDate})`),
      )
  }
}
