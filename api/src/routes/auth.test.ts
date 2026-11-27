import { describe, expect, it } from 'bun:test'
import request from 'supertest'
import { createApp } from '../app.ts'
import { loadEnvironmentConfig } from '../config/environment.ts'
import { seedDatabase } from '../db/seed.ts'
import { ACTIVE_DIRECTORY_STATUS } from '../identity/identityProvider.ts'
import type { DirectoryAccount } from '../identity/identityProvider.ts'
import { InMemoryIdentityProvider } from '../identity/inMemoryIdentityProvider.ts'
import { requireDepartmentHead, requireRoles } from '../middleware/authMiddleware.ts'
import { InMemoryTicketStore } from '../repositories/inMemoryTicketStore.ts'

const TEST_PIN = 'plain-pin-1'
const BCRYPT_TEST_COST = 4
const SALES_DEPARTMENT = { code: 'KD', name: 'Kinh doanh' }
const config = loadEnvironmentConfig({ NODE_ENV: 'development', PORT: '3001' })

function buildAccount(overrides: Partial<DirectoryAccount> = {}): DirectoryAccount {
  return {
    id: 'account-1',
    code: 'E001',
    sale: 'nv001',
    name: 'Nguyễn Văn Một',
    email: 'Van.Mot@Example.com',
    pin: TEST_PIN,
    isActive: true,
    isLocked: false,
    status: ACTIVE_DIRECTORY_STATUS,
    groupCodes: [],
    departments: [SALES_DEPARTMENT],
    ...overrides,
  }
}

async function setupApp(accounts: DirectoryAccount[] = [buildAccount()]) {
  const store = new InMemoryTicketStore()
  const identityProvider = new InMemoryIdentityProvider(accounts, [SALES_DEPARTMENT])
  const app = createApp(config, { store, identityProvider })
  return { app, store, identityProvider }
}

function login(app: ReturnType<typeof createApp>, username: string, password: string) {
  return request(app).post('/api/auth/login').send({ username, password })
}

describe('Authentication & Session Management', () => {
  async function setupDemoApp() {
    const store = new InMemoryTicketStore()
    await seedDatabase(store, new Date('2026-11-05T12:00:00Z'))
    return { app: createApp(config, { store }), store }
  }

  it('should_return_session_token_and_user_profile_when_credentials_are_valid', async () => {
    const { app } = await setupDemoApp()

    const res = await login(app, 'minhanh', 'ticket123')

    expect(res.status).toBe(200)
    expect(res.body.token).toBeDefined()
    expect(res.body.user.username).toBe('minhanh')
    expect(res.body.user.name).toBe('Nguyễn Minh Anh')
    expect(res.body.user.departments).toEqual(['Kinh doanh'])
    expect(res.body.user.role).toBe('staff')
    expect(res.body.user.isDepartmentHead).toBe(false)
  })

  it('should_return_generic_unauthorized_error_when_username_or_password_is_incorrect', async () => {
    const { app } = await setupDemoApp()

    const unknownUser = await login(app, 'non_existent_user', 'wrong_password')
    expect(unknownUser.status).toBe(401)
    expect(unknownUser.body.message).toBe('Invalid username or password')

    const wrongPin = await login(app, 'minhanh', 'wrong_password')
    expect(wrongPin.status).toBe(401)
    expect(wrongPin.body.message).toBe('Invalid username or password')
  })

  it('should_return_personal_information_via_me_endpoint', async () => {
    const { app } = await setupDemoApp()
    const loginRes = await login(app, 'vankhoa', 'ticket123')

    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${loginRes.body.token}`)

    expect(meRes.status).toBe(200)
    expect(meRes.body.user.username).toBe('vankhoa')
    expect(meRes.body.user.role).toBe('head')
    expect(meRes.body.user.departments).toEqual(['Công nghệ thông tin'])
    expect(meRes.body.user.isDepartmentHead).toBe(true)
  })

  it('should_enforce_role_and_department_head_guards_correctly', () => {
    const reqStaff: any = { viewer: { role: 'staff', isDepartmentHead: false } }
    const reqHead: any = { viewer: { role: 'head', isDepartmentHead: true } }
    const headRoleGuard = requireRoles('head')
    const headGuard = requireDepartmentHead()

    let nextCalled = false
    const next = () => {
      nextCalled = true
    }
    const res: any = {
      statusCode: 200,
      status(code: number) {
        this.statusCode = code
        return this
      },
      json() {
        return this
      },
    }

    nextCalled = false
    headRoleGuard(reqStaff, res, next)
    expect(nextCalled).toBe(false)
    expect(res.statusCode).toBe(403)

    nextCalled = false
    headRoleGuard(reqHead, res, next)
    expect(nextCalled).toBe(true)

    nextCalled = false
    res.statusCode = 200
    headGuard(reqStaff, res, next)
    expect(nextCalled).toBe(false)
    expect(res.statusCode).toBe(403)

    nextCalled = false
    headGuard(reqHead, res, next)
    expect(nextCalled).toBe(true)
  })

  it('should_expose_departments_to_signed_in_users', async () => {
    const { app } = await setupDemoApp()
    const loginRes = await login(app, 'minhanh', 'ticket123')

    const res = await request(app).get('/api/auth/departments').set('Authorization', `Bearer ${loginRes.body.token}`)

    expect(res.status).toBe(200)
    expect(res.body.departments.length).toBeGreaterThan(0)
  })

  it('should_reject_unauthenticated_request_when_listing_departments', async () => {
    const { app } = await setupDemoApp()

    const res = await request(app).get('/api/auth/departments')

    expect(res.status).toBe(401)
  })
})

describe('Directory login', () => {
  it('should_login_when_pin_is_plain', async () => {
    const { app } = await setupApp()

    const res = await login(app, 'nv001', TEST_PIN)

    expect(res.status).toBe(200)
    expect(res.body.user.username).toBe('nv001')
    expect(res.body.user.departments).toEqual(['Kinh doanh'])
    expect(res.body.user.email).toBe('van.mot@example.com')
  })

  it('should_login_when_pin_is_bcrypt', async () => {
    const hashedPin = await Bun.password.hash(TEST_PIN, { algorithm: 'bcrypt', cost: BCRYPT_TEST_COST })
    const { app } = await setupApp([buildAccount({ pin: hashedPin })])

    const ok = await login(app, 'nv001', TEST_PIN)
    const wrong = await login(app, 'nv001', 'other-pin')

    expect(ok.status).toBe(200)
    expect(wrong.status).toBe(401)
  })

  it('should_pick_active_row_when_sale_is_duplicated', async () => {
    const { app } = await setupApp([
      buildAccount({ id: 'old-row', isActive: false, name: 'Bản ghi cũ' }),
      buildAccount({ id: 'new-row', name: 'Bản ghi mới' }),
    ])

    const res = await login(app, 'nv001', TEST_PIN)

    expect(res.status).toBe(200)
    expect(res.body.user.id).toBe('new-row')
    expect(res.body.user.name).toBe('Bản ghi mới')
  })

  it('should_reject_when_pin_matches_two_rows', async () => {
    const { app } = await setupApp([buildAccount({ id: 'row-a' }), buildAccount({ id: 'row-b' })])

    const res = await login(app, 'nv001', TEST_PIN)

    expect(res.status).toBe(401)
    expect(res.body.message).toBe('Invalid username or password')
  })

  it('should_reject_when_account_has_no_active_department', async () => {
    const { app } = await setupApp([buildAccount({ departments: [] })])

    const res = await login(app, 'nv001', TEST_PIN)

    expect(res.status).toBe(403)
    expect(res.body.error).toBe('AccountNoDepartment')
  })

  it('should_map_staff_when_account_is_in_no_head_group', async () => {
    const { app } = await setupApp([buildAccount({ groupCodes: ['OTHER_GROUP'] })])

    const res = await login(app, 'nv001', TEST_PIN)

    expect(res.status).toBe(200)
    expect(res.body.user.role).toBe('staff')
    expect(res.body.user.isDepartmentHead).toBe(false)
  })

  it('should_map_head_when_in_ticket_head_group', async () => {
    const { app } = await setupApp([buildAccount({ groupCodes: ['OTHER_GROUP', config.headGroupCode] })])

    const res = await login(app, 'nv001', TEST_PIN)

    expect(res.status).toBe(200)
    expect(res.body.user.role).toBe('head')
    expect(res.body.user.isDepartmentHead).toBe(true)
  })

  it('should_reject_when_account_is_locked', async () => {
    const { app, identityProvider } = await setupApp()
    identityProvider.replaceAccount('account-1', { isLocked: true })

    const res = await login(app, 'nv001', TEST_PIN)

    expect(res.status).toBe(403)
    expect(res.body.error).toBe('AccountLocked')
  })

  it('should_not_expose_pin_in_response', async () => {
    const { app } = await setupApp()

    const res = await login(app, 'nv001', TEST_PIN)

    expect(JSON.stringify(res.body)).not.toContain(TEST_PIN)
    expect(res.body.user.pin).toBeUndefined()
    expect(res.body.user.password).toBeUndefined()
  })

  it('should_keep_avatar_when_member_logs_in_again', async () => {
    const { app, store } = await setupApp()
    await login(app, 'nv001', TEST_PIN)
    const member = await store.members.findById('account-1')
    await store.members.save({ ...member!, avatarAttachmentId: 'avatar-1' })

    const res = await login(app, 'nv001', TEST_PIN)

    expect(res.status).toBe(200)
    expect(res.body.user.avatarAttachmentId).toBe('avatar-1')
  })

  it('should_reject_when_credentials_are_missing', async () => {
    const { app } = await setupApp()

    const res = await request(app).post('/api/auth/login').send({})

    expect(res.status).toBe(401)
  })
})
