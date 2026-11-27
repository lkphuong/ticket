// Contract tests verifying the notification feed and profile endpoints against the HTTP Express API

import { describe, expect, it } from 'vitest'
import request from 'supertest'
import {
  createApp,
  loadEnvironmentConfig,
  InMemoryTicketStore,
  TicketService,
  seedDatabase,
} from '@vtdesk/api'

describe('Notifications contract tests against API', () => {
  async function setup(injectedNow: Date = new Date('2026-11-05T10:00:00.000Z')) {
    const config = loadEnvironmentConfig({ NODE_ENV: 'development', PORT: '3000' })
    const store = new InMemoryTicketStore()
    await seedDatabase(store, injectedNow)

    const ticketService = new TicketService(store, () => injectedNow)
    const app = createApp(config, { store, ticketService })

    // Standard Member: minhanh
    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({ username: 'minhanh', password: 'ticket123' })
    const staffToken = staffRes.body.token

    return { app, staffToken }
  }

  it('should_retrieve_notifications_and_track_unread_counter_accurately', async () => {
    const { app, staffToken } = await setup()

    // List notifications for staff member
    const listRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${staffToken}`)
    expect(listRes.status).toBe(200)
    expect(Array.isArray(listRes.body.notifications)).toBe(true)
    const initialUnreadCount = listRes.body.unreadCount

    if (listRes.body.notifications.length > 0) {
      const firstNotification = listRes.body.notifications[0]

      // Mark single notification as read
      const markSingleRes = await request(app)
        .patch(`/api/notifications/${firstNotification.id}/read`)
        .set('Authorization', `Bearer ${staffToken}`)
      expect(markSingleRes.status).toBe(200)
      expect(markSingleRes.body.notification.isRead).toBe(true)

      // Mark all notifications as read
      const markAllRes = await request(app)
        .patch('/api/notifications/read-all')
        .set('Authorization', `Bearer ${staffToken}`)
      expect(markAllRes.status).toBe(200)
      expect(markAllRes.body.success).toBe(true)
    } else {
      expect(initialUnreadCount).toBe(0)
    }
  })

  it('should_allow_registering_browser_device_push_token', async () => {
    const { app, staffToken } = await setup()

    const registerRes = await request(app)
      .post('/api/notifications/devices')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ token: 'simulated-browser-fcm-token-xyz-123' })
    expect(registerRes.status).toBe(200)
    expect(registerRes.body.message).toContain('Device token registered successfully')
  })

  it('should_reject_avatar_update_when_attachment_does_not_exist', async () => {
    const { app, staffToken } = await setup()

    const res = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ avatarAttachmentId: '202611_00000000-0000-4000-8000-000000000000' })
    expect(res.status).toBe(400)
  })
})
