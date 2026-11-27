import { describe, expect, it } from 'bun:test'
import request from 'supertest'
import { createApp } from '../app.ts'
import { loadEnvironmentConfig } from '../config/environment.ts'
import { seedDatabase } from '../db/seed.ts'
import { buildDemoDepartments, createDemoIdentityProvider } from '../identity/demoDirectory.ts'
import { ACTIVE_DIRECTORY_STATUS } from '../identity/identityProvider.ts'
import { InMemoryTicketStore } from '../repositories/inMemoryTicketStore.ts'

const PASSWORD = 'ticket123'
const FIRST_DEPARTMENT = 'Kinh doanh'
const SECOND_DEPARTMENT = 'Marketing'
const RECEIVING_DEPARTMENT = 'Kế toán'
const MULTI_STAFF = 'nhieuphong'
const MULTI_HEAD = 'truongnhieuphong'
const FIRST_DEPARTMENT_HEAD = 'quocbao'

const TICKET_BODY = {
  title: 'Yêu cầu từ nhân viên nhiều phòng',
  description: 'Mô tả chi tiết yêu cầu cần phòng tiếp nhận xử lý',
  purpose: 'Kiểm tra quy tắc chọn phòng gửi khi thuộc nhiều phòng',
  expectedResult: 'Ticket được gắn đúng phòng gửi đã chọn',
  priority: 'medium',
  toDepartment: RECEIVING_DEPARTMENT,
}

describe('Members who belong to several departments', () => {
  async function setup() {
    const store = new InMemoryTicketStore()
    await seedDatabase(store, new Date('2026-11-05T12:00:00Z'))
    const config = loadEnvironmentConfig({ NODE_ENV: 'development' })
    const identityProvider = createDemoIdentityProvider(config)
    const departments = buildDemoDepartments().filter(({ name }) => [FIRST_DEPARTMENT, SECOND_DEPARTMENT].includes(name))
    const account = {
      pin: PASSWORD,
      isActive: true,
      isLocked: false,
      status: ACTIVE_DIRECTORY_STATUS,
      departments,
    }
    identityProvider.addAccount({ ...account, id: crypto.randomUUID(), code: MULTI_STAFF, sale: MULTI_STAFF, name: 'Nhân Viên Nhiều Phòng', groupCodes: [] })
    identityProvider.addAccount({
      ...account,
      id: crypto.randomUUID(),
      code: MULTI_HEAD,
      sale: MULTI_HEAD,
      name: 'Trưởng Nhiều Phòng',
      groupCodes: [config.headGroupCode],
    })
    const app = createApp(config, { store, identityProvider })

    async function login(username: string) {
      return request(app).post('/api/auth/login').send({ username, password: PASSWORD })
    }
    async function tokenFor(username: string): Promise<string> {
      return (await login(username)).body.token
    }
    function createTicket(token: string, body: Record<string, unknown>) {
      return request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send({ ...TICKET_BODY, ...body })
    }
    return { app, store, login, tokenFor, createTicket }
  }

  it('should_keep_every_directory_department_when_member_signs_in', async () => {
    const { login, store } = await setup()

    const res = await login(MULTI_STAFF)

    expect(res.status).toBe(200)
    expect([...res.body.user.departments].sort()).toEqual([FIRST_DEPARTMENT, SECOND_DEPARTMENT].sort())
    expect((await store.members.findByUsername(MULTI_STAFF))?.departments).toHaveLength(2)
  })

  it('should_require_sending_department_when_member_belongs_to_several', async () => {
    const { tokenFor, createTicket } = await setup()

    const res = await createTicket(await tokenFor(MULTI_STAFF), {})

    expect(res.status).toBe(400)
    expect(res.body.errors.fromDepartment).toBeDefined()
  })

  it('should_reject_sending_department_when_member_does_not_belong_to_it', async () => {
    const { tokenFor, createTicket } = await setup()

    const res = await createTicket(await tokenFor(MULTI_STAFF), { fromDepartment: 'Pháp chế' })

    expect(res.status).toBe(400)
    expect(res.body.errors.fromDepartment).toBeDefined()
  })

  it('should_record_chosen_sending_department_when_member_belongs_to_several', async () => {
    const { tokenFor, createTicket } = await setup()

    const res = await createTicket(await tokenFor(MULTI_STAFF), { fromDepartment: SECOND_DEPARTMENT })

    expect(res.status).toBe(201)
    expect(res.body.ticket.fromDepartment).toBe(SECOND_DEPARTMENT)
    expect(res.body.ticket.statusHistory[0].actor.department).toBe(SECOND_DEPARTMENT)
  })

  it('should_allow_sending_to_another_own_department_when_it_differs_from_sending_one', async () => {
    const { tokenFor, createTicket } = await setup()
    const token = await tokenFor(MULTI_STAFF)

    const allowed = await createTicket(token, { fromDepartment: FIRST_DEPARTMENT, toDepartment: SECOND_DEPARTMENT })
    const refused = await createTicket(token, { fromDepartment: FIRST_DEPARTMENT, toDepartment: FIRST_DEPARTMENT })

    expect(allowed.status).toBe(201)
    expect(refused.status).toBe(400)
  })

  it('should_list_tickets_of_every_department_when_head_leads_several', async () => {
    const { app, tokenFor, createTicket } = await setup()
    const staffToken = await tokenFor(MULTI_STAFF)
    await createTicket(staffToken, { fromDepartment: FIRST_DEPARTMENT, title: 'Ticket từ phòng Kinh doanh' })
    await createTicket(staffToken, { fromDepartment: SECOND_DEPARTMENT, title: 'Ticket từ phòng Marketing' })

    const res = await request(app)
      .get('/api/tickets?limit=100')
      .set('Authorization', `Bearer ${await tokenFor(MULTI_HEAD)}`)

    const titles = res.body.tickets.map((ticket: { title: string }) => ticket.title)
    expect(titles).toContain('Ticket từ phòng Kinh doanh')
    expect(titles).toContain('Ticket từ phòng Marketing')
  })

  it('should_let_head_report_on_each_own_department_and_refuse_others', async () => {
    const { app, tokenFor } = await setup()
    const token = await tokenFor(MULTI_HEAD)

    const own = await request(app).get(`/api/reports/dashboard?department=${encodeURIComponent(SECOND_DEPARTMENT)}`).set('Authorization', `Bearer ${token}`)
    const other = await request(app).get('/api/reports/dashboard?department=Pháp chế').set('Authorization', `Bearer ${token}`)

    expect(own.status).toBe(200)
    expect(other.status).toBe(403)
  })

  it('should_require_leaving_department_when_member_belongs_to_several', async () => {
    const { app, tokenFor } = await setup()

    const res = await request(app)
      .post('/api/department-transfers')
      .set('Authorization', `Bearer ${await tokenFor(MULTI_STAFF)}`)
      .send({ toDepartment: 'Pháp chế' })

    expect(res.status).toBe(400)
  })

  it('should_replace_only_the_leaving_department_when_head_approves', async () => {
    const { app, store, tokenFor } = await setup()
    const staffToken = await tokenFor(MULTI_STAFF)
    const created = await request(app)
      .post('/api/department-transfers')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ toDepartment: 'Pháp chế', fromDepartment: SECOND_DEPARTMENT })
    expect(created.status).toBe(201)
    expect(created.body.transfer.fromDepartment).toBe(SECOND_DEPARTMENT)

    const approved = await request(app)
      .post(`/api/department-transfers/${created.body.transfer.id}/approve`)
      .set('Authorization', `Bearer ${await tokenFor(FIRST_DEPARTMENT_HEAD)}`)

    // The head of Kinh doanh does not lead Marketing, so only a head of the leaving department may decide
    expect(approved.status).toBe(403)
    const decidedByLeavingHead = await request(app)
      .post(`/api/department-transfers/${created.body.transfer.id}/approve`)
      .set('Authorization', `Bearer ${await tokenFor(MULTI_HEAD)}`)
    expect(decidedByLeavingHead.status).toBe(200)
    const departments = (await store.members.findByUsername(MULTI_STAFF))?.departments
    expect([...(departments ?? [])].sort()).toEqual([FIRST_DEPARTMENT, 'Pháp chế'].sort())
  })

  it('should_block_only_when_active_work_belongs_to_the_department_being_left', async () => {
    const { app, store, tokenFor } = await setup()
    const staffToken = await tokenFor(MULTI_STAFF)
    const [template] = await store.tickets.findAll()
    await store.tickets.save({
      ...template,
      id: crypto.randomUUID(),
      code: 'TCK-TEST-0001',
      status: 'in_progress',
      toDepartment: FIRST_DEPARTMENT,
      fromDepartment: RECEIVING_DEPARTMENT,
      assigneeName: 'Nhân Viên Nhiều Phòng',
    })
    const headToken = await tokenFor(MULTI_HEAD)

    async function decide(fromDepartment: string) {
      const created = await request(app)
        .post('/api/department-transfers')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ toDepartment: 'Pháp chế', fromDepartment })
      return request(app).post(`/api/department-transfers/${created.body.transfer.id}/approve`).set('Authorization', `Bearer ${headToken}`)
    }

    expect((await decide(FIRST_DEPARTMENT)).status).toBe(409)
    // A blocked request stays pending, so it is withdrawn before the next one
    await request(app).delete('/api/department-transfers/mine').set('Authorization', `Bearer ${staffToken}`)
    expect((await decide(SECOND_DEPARTMENT)).status).toBe(200)
  })
})
