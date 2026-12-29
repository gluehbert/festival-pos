import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { call } from '../setup/call'

// Links of a tenant start with /b/<slug>/: the device remembers the tenant,
// and requests without a sign-in (guest PIN, staff login) use it.
beforeAll(async () => {
  await installCommonMocks()
})

const OTHER = '00000000-0000-4000-8000-000000000002'
let ctx: RouteTestCtx

async function open(url: string) {
  const { makeEvent } = await import('../setup/h3-event')
  const handler = (await import('../../server/routes/b/[...path].get')).default as (e: unknown) => Promise<unknown>
  const { event, getSetCookies, getHeader } = makeEvent({ url })
  try {
    await handler(event)
  }
  catch (err) {
    return { status: (err as { statusCode: number }).statusCode, cookies: getSetCookies(), location: undefined }
  }
  return { status: event.node.res.statusCode, cookies: getSetCookies(), location: getHeader('location') }
}

describe('tenant links', () => {
  let otherEventId: string
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    const { seedEvent } = await import('../setup/pg-mem-db')
    seedEvent(ctx.mem)
    ctx.mem.public.none(`INSERT INTO tenants (id, slug, name) VALUES ('${OTHER}', 'other-club', 'Other club')`)
    otherEventId = (ctx.mem.public.one(`INSERT INTO events (tenant_id, name, pin_code, table_range_from, table_range_to, is_active)
      VALUES ('${OTHER}', 'Other fest', 'DEMO1', 1, 10, true) RETURNING id`) as { id: string }).id
  })

  it('remembers the tenant and opens the page with its query', async () => {
    const r = await open('/b/other-club/t/4?k=abc')
    expect(r.status).toBe(302)
    expect(r.location).toBe('/t/4?k=abc')
    expect(r.cookies.join(';')).toMatch(/pos_tenant=other-club/)
    expect((await open('/b/other-club')).location).toBe('/')
  })

  it('stays on this site and refuses unknown or suspended tenants', async () => {
    expect((await open('/b/other-club//evil.example/x')).location).toBe('/evil.example/x')
    expect((await open('/b/nope/t/1')).status).toBe(404)
    expect((await open('/b/Other%20Club/t/1')).status).toBe(404)
    ctx.mem.public.none(`UPDATE tenants SET status = 'suspended' WHERE id = '${OTHER}'`)
    const r = await open('/b/other-club/t/1')
    expect(r.status).toBe(404)
    expect(r.cookies).toEqual([])
  })

  it('signs a guest in to the remembered tenant', async () => {
    const { makeEvent } = await import('../setup/h3-event')
    const handler = (await import('../../server/api/session.post')).default as (e: unknown) => Promise<{ eventId: string }>
    ctx.setBody({ tableNo: 4, pin: 'DEMO1' })
    const { event } = makeEvent({ method: 'POST', cookies: { pos_tenant: 'other-club' } })
    expect((await handler(event)).eventId).toBe(otherEventId)
  })

  it('prints join links with the tenant in them', async () => {
    const admin = { staffId: (ctx.mem.public.one(`INSERT INTO staff (tenant_id, username, password_hash, role)
      VALUES ('${OTHER}', 'boss', 'h', 'admin') RETURNING id`) as { id: string }).id, role: 'admin' as const, tenantId: OTHER }
    ctx.mem.public.none(`UPDATE events SET join_code = 'JOIN42' WHERE id = '${otherEventId}'`)
    const r = await call<{ url: string }>('../../server/api/admin/events/[id]/join.get', { staff: admin, params: { id: otherEventId } })
    expect(r.body.url).toMatch(/\/b\/other-club\/staff\/join\/JOIN42$/)
  })
})
