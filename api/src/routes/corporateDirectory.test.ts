import { describe, expect, it } from 'bun:test'
import request from 'supertest'
import { createApp } from '../app.ts'
import { loadEnvironmentConfig } from '../config/environment.ts'
import { seedDatabase } from '../db/seed.ts'
import { buildDemoAccounts, buildDemoDepartments } from '../identity/demoDirectory.ts'
import { InMemoryIdentityProvider } from '../identity/inMemoryIdentityProvider.ts'
import { MemberDirectoryService } from '../identity/memberDirectoryService.ts'
import { InMemoryTicketStore } from '../repositories/inMemoryTicketStore.ts'

const NOW = new Date('2026-11-05T12:00:00Z')
const IT = 'Công nghệ thông tin'
const HR = 'Nhân sự'
const CONFIG = loadEnvironmentConfig({ NODE_ENV: 'development' })

async function setup() {
  const store = new InMemoryTicketStore()
  await seedDatabase(store, NOW)
  const departments = buildDemoDepartments()
  const accounts = buildDemoAccounts(CONFIG)
  const demo = accounts.find(({ sale }) => sale === 'giahuy')!
  const newcomer = { ...demo, id: crypto.randomUUID(), code: 'newcomer', pin: 'new-pin' }
  const locked = { ...newcomer, id: crypto.randomUUID(), code: 'locked', sale: 'locked', isLocked: true }
  const identity = new InMemoryIdentityProvider([...accounts, newcomer, locked], departments)
  let clock = NOW.getTime()
  const directory = new MemberDirectoryService(identity, store.members, CONFIG.headGroupCode, () => clock)
  const app = createApp(CONFIG, { store, identityProvider: identity, memberDirectory: directory })
  const login = async (username: string, password = 'ticket123') => {
    const response = await request(app).post('/api/auth/login').send({ username, password })
    expect(response.status).toBe(200)
    return { Authorization: `Bearer ${response.body.token}` }
  }
  return { store, app, identity, departments, newcomer, demo, login, expire: () => { clock += 60_001 } }
}

describe('corporate directory and ticket identity', () => {
  it('assigns a never-signed-in duplicate by ID and isolates access and notifications', async () => {
    const { store, app, newcomer, demo, login } = await setup()
    const manager = await login('vankhoa')
    await store.members.save({ ...(await store.members.findById(demo.id))!, avatarAttachmentId: '202611_avatar' })
    const listed = await request(app).get('/api/members/directory').set(manager)
    expect(listed.status).toBe(200)
    expect(listed.body.members.find((member: { id: string }) => member.id === newcomer.id)).toEqual({
      id: newcomer.id, employeeCode: newcomer.code, username: newcomer.sale, name: newcomer.name, departments: [IT], isDepartmentHead: false, role: 'staff',
    })
    expect(listed.body.members.find((member: { id: string }) => member.id === demo.id).avatarAttachmentId).toBe('202611_avatar')
    expect(listed.body.members.some((member: { username: string }) => member.username === 'locked')).toBe(false)
    expect(await store.members.findById(newcomer.id)).toBeNull()

    const ticket = (await store.tickets.findAll()).find((item) => item.toDepartment === IT && item.status === 'open')!
    const assign = (selection: Record<string, string>) => request(app).patch(`/api/tickets/${ticket.id}/assign`).set(manager).send(selection)
    expect((await assign({ assigneeName: newcomer.name })).status).toBe(400)
    const result = await assign({ assigneeId: newcomer.id })
    expect(result.status).toBe(200)
    expect(result.body.ticket.assigneeId).toBe(newcomer.id)

    const original = await login(demo.sale)
    const newer = await login(newcomer.sale, newcomer.pin)
    expect((await request(app).get(`/api/tickets/${ticket.id}`).set(original)).status).toBe(404)
    expect((await request(app).get(`/api/tickets/${ticket.id}`).set(newer)).status).toBe(200)
    const deniedList = await request(app).get('/api/tickets?scope=assigned').set(original)
    const allowedList = await request(app).get('/api/tickets?scope=assigned').set(newer)
    expect(deniedList.body.tickets.some((item: { id: string }) => item.id === ticket.id)).toBe(false)
    expect(allowedList.body.tickets.some((item: { id: string }) => item.id === ticket.id)).toBe(true)

    const originalFeed = await request(app).get('/api/notifications').set(original)
    const newFeed = await request(app).get('/api/notifications').set(newer)
    expect(originalFeed.body.notifications).toEqual([])
    expect(newFeed.body.unreadCount).toBe(1)
    const notification = newFeed.body.notifications[0]
    expect(notification.type).toBe('ticket_assigned')
    await request(app).patch(`/api/notifications/${notification.id}/read`).set(original)
    expect((await request(app).get('/api/notifications').set(newer)).body.unreadCount).toBe(1)
  })

  it('keeps an approved transfer in MongoDB and follows later MSSQL changes for an existing session', async () => {
    const { store, app, identity, departments, newcomer, login, expire } = await setup()
    identity.replaceAccount(newcomer.id, { name: "Nhân viên thử chuyển phòng" })
    const staff = await login(newcomer.sale, newcomer.pin)
    const manager = await login('vankhoa')
    const transfer = await request(app).post('/api/department-transfers').set(staff).send({ toDepartment: HR })
    expect(transfer.status).toBe(201)
    const decided = await request(app).post(`/api/department-transfers/${transfer.body.transfer.id}/approve`).set(manager)
    expect(decided.status).toBe(200)
    expect((await store.members.findById(newcomer.id))?.departments).toEqual([IT])
    expect((await request(app).get('/api/auth/me').set(staff)).body.user.departments).toEqual([IT])

    identity.replaceAccount(newcomer.id, { departments: departments.filter(({ name }) => name === HR) })
    expire()
    expect((await request(app).get('/api/auth/me').set(staff)).body.user.departments).toEqual([HR])
    expect((await store.members.findById(newcomer.id))?.departments).toEqual([IT])
  })

  it('does not authorize a stale directory after a failed refresh', async () => {
    const { app, identity, login, expire } = await setup()
    const viewer = await login('minhanh')
    expect((await request(app).get('/api/members/directory').set(viewer)).status).toBe(200)
    identity.readDirectory = async () => { throw new Error('database connection detail') }
    expire()
    const unavailable = await request(app).get('/api/members/directory').set(viewer)
    expect(unavailable.status).toBe(503)
    expect(unavailable.body.error).toBe('DirectoryUnavailable')
    expect(unavailable.text).not.toContain('database connection detail')
  })
})
