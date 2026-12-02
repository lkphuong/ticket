import type { DirectoryPerson } from '../identity/identityProvider.ts'
import type { MemberDirectoryService } from '../identity/memberDirectoryService.ts'
import type { Ticket } from '@vtdesk/domain'
import type { DbNotification, ITicketStore } from '../repositories/interfaces.ts'
import { collectDirectoryKeys, resolveRecipients } from './notificationRecipients.ts'
import type { MemberDirectory, RecipientDraft } from './notificationRecipients.ts'
import type { IPushGateway } from './pushGateway.ts'

export interface INotificationChannel {
  send(notification: DbNotification): Promise<void>
}

// Null object pattern implementation for environments without external push providers
export class NoopNotificationChannel implements INotificationChannel {
  async send(_notification: DbNotification): Promise<void> {
    // Operation intentionally blank
  }
}

export type TicketDomainEvent = { readonly actorId?: string } & (
  | {
      type: 'ticket_created'
      ticket: Ticket
      actorUsername: string
    }
  | {
      type: 'ticket_assigned'
      ticket: Ticket
      actorUsername: string
    }
  | {
      type: 'status_waiting'
      ticket: Ticket
      actorUsername: string
      reason?: string
    }
  | {
      type: 'status_resolved'
      ticket: Ticket
      actorUsername: string
    }
  | {
      type: 'comment_added'
      ticket: Ticket
      commentAuthorUsername: string
      body: string
    }
  | {
      type: 'result_confirmed'
      ticket: Ticket
      actorUsername: string
      rating: number
    }
  | {
      type: 'result_approved'
      ticket: Ticket
      actorUsername: string
    }
  | {
      type: 'approval_rejected'
      ticket: Ticket
      actorUsername: string
      reason: string
    }
  | {
      type: 'ticket_rework'
      ticket: Ticket
      actorUsername: string
      reason: string
    }
  | {
      type: 'ticket_reopened'
      ticket: Ticket
      actorUsername: string
      reason: string
    }
  | {
      type: 'ticket_cancelled'
      ticket: Ticket
      actorUsername: string
      reason: string
    }
  | {
      type: 'deadline_impending'
      ticket: Ticket
    }
  | {
      type: 'deadline_overdue'
      ticket: Ticket
    }
)

export class NotificationService {
  constructor(
    private readonly store: ITicketStore,
    private readonly channel: INotificationChannel = new NoopNotificationChannel(),
    private readonly clock: () => Date = () => new Date(),
    private readonly pushGateway?: IPushGateway,
    private readonly directory?: MemberDirectoryService,
  ) {}

  // Dispatches one domain event into targeted recipient in-app notifications
  async dispatch(event: TicketDomainEvent): Promise<void> {
    await this.dispatchMany([event])
  }

  // Dispatches many events with a fixed number of database queries regardless of how many recipients they address
  async dispatchMany(events: readonly TicketDomainEvent[]): Promise<void> {
    if (events.length === 0) return
    try {
      const directory = await this.loadDirectory(events)
      const timestamp = this.clock().toISOString()
      const notifications = events.flatMap((event) =>
        resolveRecipients(event, directory).map(
          (target): DbNotification => ({
            id: crypto.randomUUID(),
            recipientUsername: target.username,
            ...(this.directory && target.memberId && { recipientId: target.memberId }),
            ticketId: event.ticket.id,
            type: event.type,
            title: target.title,
            body: target.body,
            isRead: false,
            createdAt: timestamp,
          }),
        ),
      )
      await this.deliver(notifications)
    } catch (err: unknown) {
      // Isolate notifications failure to preserve business transactional integrity
      console.error(
        `[NotificationService] Unexpected error while dispatching notification: ${err instanceof Error ? err.message : String(err)}`,
        { eventTypes: [...new Set(events.map((event) => event.type))], eventCount: events.length },
      )
    }
  }

  // Notifies members about an event that is not tied to a ticket, such as a department transfer decision
  async notifyMembers(type: string, recipients: readonly RecipientDraft[]): Promise<void> {
    if (recipients.length === 0) return
    try {
      const timestamp = this.clock().toISOString()
      await this.deliver(
        recipients.map(
          (target): DbNotification => ({
            id: crypto.randomUUID(),
            recipientUsername: target.username,
            ...(this.directory && target.memberId && { recipientId: target.memberId }),
            type,
            title: target.title,
            body: target.body,
            isRead: false,
            createdAt: timestamp,
          }),
        ),
      )
    } catch (err: unknown) {
      console.error(
        `[NotificationService] Unexpected error while notifying members: ${err instanceof Error ? err.message : String(err)}`,
        { type, recipientCount: recipients.length },
      )
    }
  }

  // Persists notifications, pushes them to devices and hands them to the external channel
  private async deliver(notifications: readonly DbNotification[]): Promise<void> {
    if (notifications.length === 0) return
    await this.store.notifications.saveMany(notifications)
    await this.pushToDevices(notifications)

    for (const item of notifications) {
      // Channel failure must not abort persistence
      this.channel.send(item).catch((err) => {
        console.error(`[NotificationChannel] Failed to deliver push notification: ${err.message}`, {
          notificationId: item.id,
          recipient: item.recipientUsername,
        })
      })
    }
  }

  // Loads every member the events may address in two queries and exposes them for pure lookups
  private async loadDirectory(events: readonly TicketDomainEvent[]): Promise<MemberDirectory> {
    if (this.directory) {
      const snapshot = await this.directory.snapshot()
      return {
        findPerson: (name, id) => id ? snapshot.byId.get(id) : snapshot.byName.get(name),
        findHeads: (department) => snapshot.headsByDepartment.get(department) ?? [],
      }
    }
    const { names, ids, departments } = collectDirectoryKeys(events)
    const [membersByName, membersById, heads] = await Promise.all([
      this.store.members.findByNames(names), this.store.members.findByIds(ids), this.store.members.findHeads(departments),
    ])
    const peopleById = new Map(membersById.map((person) => [person.id, person]))
    const peopleByName = new Map<string, DirectoryPerson>()
    for (const person of membersByName) {
      if (!peopleByName.has(person.name)) peopleByName.set(person.name, person)
    }
    const wantedDepartments = new Set(departments)
    const byDepartment = new Map<string, DirectoryPerson[]>()
    for (const person of heads) {
      if (!person.isDepartmentHead) continue
      for (const department of person.departments) {
        if (!wantedDepartments.has(department)) continue
        const found = byDepartment.get(department) ?? []
        found.push(person)
        byDepartment.set(department, found)
      }
    }
    return {
      findPerson: (name, id) => id ? peopleById.get(id) : peopleByName.get(name),
      findHeads: (department) => byDepartment.get(department) ?? [],
    }
  }

  private async pushToDevices(notifications: readonly DbNotification[]): Promise<void> {
    if (!this.pushGateway) return
    const gateway = this.pushGateway
    const recipientKey = (id: string | undefined, username: string) => id ? `id:${id}` : `username:${username}`
    const groups = new Map<string, DbNotification[]>()
    for (const item of notifications) {
      const key = recipientKey(item.recipientId, item.recipientUsername)
      const group = groups.get(key) ?? []
      group.push(item)
      groups.set(key, group)
    }
    const memberIds = new Set<string>()
    const legacyUsernames = new Set<string>()
    for (const [item] of groups.values()) {
      if (item.recipientId) memberIds.add(item.recipientId)
      else legacyUsernames.add(item.recipientUsername)
    }
    const devices = await this.store.deviceTokens.findByRecipients([...memberIds], [...legacyUsernames])
    const tokensByRecipient = new Map<string, string[]>()
    for (const device of devices) {
      const key = recipientKey(device.memberId, device.username)
      const tokens = tokensByRecipient.get(key) ?? []
      tokens.push(device.token)
      tokensByRecipient.set(key, tokens)
    }

    const invalidTokens = new Set<string>()
    const pending = groups.entries()
    const worker = async () => {
      for (const [key, items] of pending) {
        const tokens = tokensByRecipient.get(key)
        if (!tokens?.length) continue
        for (const item of items) {
          try {
            const result = await gateway.sendToDevices(tokens, {
              title: item.title,
              body: item.body,
              data: item.ticketId ? { ticketId: item.ticketId } : undefined,
            })
            for (const token of result.invalidTokens ?? []) invalidTokens.add(token)
          } catch (error) {
            console.error('[NotificationService] Push delivery failed', { type: item.type, notificationId: item.id, error })
          }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(groups.size, 5) }, worker))
    await this.store.deviceTokens.deleteByTokens([...invalidTokens])
  }

  // Registers a device push token for an authenticated user
  async registerDeviceToken(username: string, token: string, memberId?: string): Promise<void> {
    const trimmed = token.trim()
    if (!trimmed) {
      throw new Error('Device token cannot be empty.')
    }
    await this.store.deviceTokens.save({
      id: crypto.randomUUID(),
      username,
      token: trimmed,
      ...(this.directory && memberId && { memberId }),
      createdAt: this.clock(),
    })
  }

  // Removes a registered device token when revoked or user logs out
  async unregisterDeviceToken(token: string, memberId?: string): Promise<void> {
    const trimmed = token.trim()
    if (!trimmed) {
      return
    }
    await this.store.deviceTokens.deleteByToken(trimmed, this.directory ? memberId : undefined)
  }

  // Retrieves registered device tokens for a given username
  async getDeviceTokens(username: string): Promise<string[]> {
    const items = await this.store.deviceTokens.findByUsername(username)
    return items.map((i) => i.token)
  }

  private async legacyUsername(username: string): Promise<string> {
    const snapshot = await this.directory?.snapshot()
    return snapshot?.ambiguousUsernames.has(username) ? '' : username
  }

  async listNotifications(username: string, memberId?: string): Promise<DbNotification[]> {
    return this.store.notifications.findByRecipient(await this.legacyUsername(username), memberId)
  }

  async markAsRead(id: string, username?: string, memberId?: string): Promise<void> {
    await this.store.notifications.markAsRead(id, username === undefined ? undefined : await this.legacyUsername(username), memberId)
  }

  async markAllAsRead(username: string, memberId?: string): Promise<void> {
    await this.store.notifications.markAllAsRead(await this.legacyUsername(username), memberId)
  }
}
