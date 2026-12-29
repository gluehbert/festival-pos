import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { call } from '../setup/call'
import { DEFAULT_TENANT_ID } from '../../server/db/schema-tenant'

// The platform admin runs tenants: creates one with its first admin and can
// suspend it. Tenant admins, the first tenant's included, cannot.
beforeAll(async () => {
  await installCommonMocks()
})

let ctx: RouteTestCtx
let platform: { staffId: string; role: 'admin'; tenantId: string }
let admin: { staffId: string; role: 'admin'; tenantId: string }

const create = (body: Record<string, unknown>, who = platform) =>
  call<{ id: string; slug: string; status: string }>('../../server/api/platform/tenants/index.post', { method: 'POST', staff: who, body })
const setStatus = (id: string, status: string, who = platform) =>
  call<{ status: string }>('../../server/api/platform/tenants/[id].patch', { method: 'PATCH', staff: who, params: { id }, body: { status } })
const NEW = { slug: 'tsv-nord', name: 'TSV Nord', kind: 'club', adminUsername: 'chef', adminPassword: 'a-long-secret-1' }

describe('platform tenants', () => {
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    const id = (sql: string) => (ctx.mem.public.one(sql) as { id: string }).id
    platform = { staffId: id(`INSERT INTO staff (username, password_hash, role) VALUES ('ops', 'h', 'admin') RETURNING id`), role: 'admin', tenantId: DEFAULT_TENANT_ID }
    admin = { staffId: id(`INSERT INTO staff (username, password_hash, role) VALUES ('boss', 'h', 'admin') RETURNING id`), role: 'admin', tenantId: DEFAULT_TENANT_ID }
    vi.stubEnv('PLATFORM_ADMIN_IDS', `x, ${platform.staffId}`)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('creates a tenant with its first admin and logs it', async () => {
    const r = await create(NEW)
    expect(r.status).toBe(201)
    expect(r.body).toMatchObject({ slug: 'tsv-nord', status: 'active' })
    expect(ctx.mem.public.one(`SELECT username, role FROM staff WHERE tenant_id = '${r.body.id}'`)).toEqual({ username: 'chef', role: 'admin' })
    expect(ctx.mem.public.one(`SELECT tenant_id, action, target_id FROM audit_log`))
      .toEqual({ tenant_id: DEFAULT_TENANT_ID, action: 'tenant_create', target_id: r.body.id })

    const login = await call<{ username: string }>('../../server/api/auth/login.post', {
      method: 'POST', url: '/api/auth/login?tenant=tsv-nord', body: { username: 'chef', secret: NEW.adminPassword },
    })
    expect(login.body.username).toBe('chef')

    const list = await call<{ tenants: Array<{ slug: string }> }>('../../server/api/platform/tenants/index.get', { staff: platform })
    expect(list.body.tenants.map((t) => t.slug).sort()).toEqual(['main', 'tsv-nord'])
  })

  it('refuses a taken or malformed slug and a weak password', async () => {
    await create(NEW)
    expect((await create(NEW)).status).toBe(409)
    expect((await create({ ...NEW, slug: 'TSV Nord' })).status).toBe(400)
    expect((await create({ ...NEW, slug: '-x' })).status).toBe(400)
    expect((await create({ ...NEW, slug: 'other', adminPassword: 'short' })).status).toBe(400)
  })

  it('suspends and reactivates a tenant, never the first one', async () => {
    const { body } = await create(NEW)
    expect((await setStatus(body.id, 'suspended')).body.status).toBe('suspended')
    expect((await setStatus(body.id, 'active')).body.status).toBe('active')
    expect((await setStatus(DEFAULT_TENANT_ID, 'suspended')).status).toBe(409)
    expect((await setStatus('00000000-0000-4000-8000-0000000000ff', 'suspended')).status).toBe(404)
  })

  it('is closed to tenant admins and to everyone without the setting', async () => {
    expect((await create(NEW, admin)).status).toBe(403)
    expect((await call('../../server/api/platform/tenants/index.get', { staff: admin })).status).toBe(403)
    expect((await setStatus(DEFAULT_TENANT_ID, 'active', admin)).status).toBe(403)
    vi.stubEnv('PLATFORM_ADMIN_IDS', '')
    expect((await call('../../server/api/platform/tenants/index.get', { staff: platform })).status).toBe(403)
    expect((await call('../../server/api/platform/tenants/index.get', {})).status).toBe(401)
  })

  it('lets the one-tap preview admin in on preview deployments only', async () => {
    vi.stubEnv('PLATFORM_ADMIN_IDS', '')
    const preview = { ...admin, username: 'preview-admin' }
    const list = () => call('../../server/api/platform/tenants/index.get', { staff: preview })
    expect((await list()).status).toBe(403)
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect((await list()).status).toBe(200)
    expect((await call('../../server/api/platform/tenants/index.get', { staff: { ...preview, tenantId: '00000000-0000-4000-8000-000000000002' } })).status).toBe(403)
  })
})
