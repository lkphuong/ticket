import { expect, it } from 'bun:test'
import request from 'supertest'
import { createApp } from '../app.ts'
import { loadEnvironmentConfig } from '../config/environment.ts'
import { seedDatabase } from '../db/seed.ts'
import { InMemoryTicketStore } from '../repositories/inMemoryTicketStore.ts'

it('counts more than 100 visible tickets and opens a detail outside the list page', async () => {
  const store = new InMemoryTicketStore()
  await seedDatabase(store, new Date('2026-11-05T12:00:00Z'))
  const app = createApp(loadEnvironmentConfig({ NODE_ENV: 'development' }), { store })
  const login = await request(app).post('/api/auth/login').send({ username: 'minhanh', password: 'ticket123' })
  const headers = { Authorization: `Bearer ${login.body.token}` }
  const base = (await store.tickets.findAll())[0]
  const rows = Array.from({ length: 110 }, (_, index) => ({
    ...base, id: crypto.randomUUID(), code: `TEST-${index}`,
    requesterId: login.body.user.id, assigneeId: undefined, assigneeName: undefined, status: 'resolved' as const,
    createdAt: '2025-12-31T18:00:00.000Z', updatedAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
  }))
  await store.tickets.saveMany(rows)
  const overview = await request(app).get('/api/tickets/overview?year=2026&month=1&timeZone=Asia%2FHo_Chi_Minh&confirm=6').set(headers)
  expect(overview.status).toBe(200)
  const confirm = overview.body.inbox.find((group: { reason: string }) => group.reason === 'confirm')
  expect(confirm.total).toBe(110)
  expect(confirm.page).toBe(6)
  expect(confirm.tickets).toHaveLength(10)
  expect(confirm.tickets[0]).not.toHaveProperty('comments')
  expect(confirm.tickets[0]).not.toHaveProperty('attachments')

  const list = await request(app).get('/api/tickets?limit=100').set(headers)
  expect(list.body.tickets.some(({ id }: { id: string }) => id === rows[0].id)).toBe(false)
  const detail = await request(app).get(`/api/tickets/${rows[0].id}`).set(headers)
  expect(detail.status).toBe(200)
  expect(detail.body.ticket.id).toBe(rows[0].id)
})
