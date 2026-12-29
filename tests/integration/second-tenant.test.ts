import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { call } from '../setup/call'
import { DEFAULT_TENANT_ID } from '../../server/db/schema-tenant'

// A second tenant works through the same routes as the first. Nothing it
// writes may land on the first tenant (the tenant_id columns still default
// to it), and no id of the first tenant is reachable from it.
beforeAll(async () => {
  await installCommonMocks()
})

const OTHER = '00000000-0000-4000-8000-000000000002'
const TABLES = ['events', 'staff', 'menu_items', 'orders', 'order_items', 'payments', 'payment_items',
  'cash_sessions', 'deposit_returns', 'refunds', 'guest_sessions', 'audit_log', 'table_assignments']

let ctx: RouteTestCtx
let first: { eventId: string; staffId: string; menuItemIds: string[] }
let other: { eventId: string; menuItemId: string; admin: { staffId: string; role: 'admin'; tenantId: string }; waiter: { staffId: string; role: 'waiter'; tenantId: string } }

const one = (sql: string) => (ctx.mem.public.one(sql) as { id: string }).id
const countsOfFirst = () => Object.fromEntries(TABLES.map((t) => [t,
  (ctx.mem.public.one(`SELECT count(*)::int AS n FROM ${t} WHERE tenant_id = '${DEFAULT_TENANT_ID}'`) as { n: number }).n]))

describe('a second tenant', () => {
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    const { seedEvent } = await import('../setup/pg-mem-db')
    first = seedEvent(ctx.mem)
    ctx.mem.public.none(`INSERT INTO tenants (id, slug, name) VALUES ('${OTHER}', 'other', 'Other club')`)
    const eventId = one(`INSERT INTO events (tenant_id, name, pin_code, table_range_from, table_range_to, is_active, deposit_enabled)
      VALUES ('${OTHER}', 'Other fest', 'DEMO1', 1, 10, true, true) RETURNING id`)
    const menuItemId = one(`INSERT INTO menu_items (tenant_id, event_id, name_de, name_en, price_cents, deposit_cents, category, station)
      VALUES ('${OTHER}', '${eventId}', 'Bier', 'Beer', 400, 200, 'drink', 'bar') RETURNING id`)
    const adminId = one(`INSERT INTO staff (tenant_id, username, password_hash, role) VALUES ('${OTHER}', 'admin', 'h', 'admin') RETURNING id`)
    const waiterId = one(`INSERT INTO staff (tenant_id, username, password_hash, role) VALUES ('${OTHER}', 'anna', 'h', 'waiter') RETURNING id`)
    other = {
      eventId,
      menuItemId,
      admin: { staffId: adminId, role: 'admin', tenantId: OTHER },
      waiter: { staffId: waiterId, role: 'waiter', tenantId: OTHER },
    }
  })

  it('orders, pays, refunds and opens guest sessions without touching the first tenant', async () => {
    const before = countsOfFirst()
    const { waiter, admin } = other
    expect((await call('../../server/api/cash/session.post', { method: 'POST', staff: waiter, body: { openingCents: 0 } })).status).toBe(201)
    const order = await call<{ orderId: string; items: Array<{ orderItemId: string }> }>('../../server/api/orders/index.post', {
      method: 'POST', staff: waiter, body: { tableNo: 3, mode: 'staff_table', items: [{ menuItemId: other.menuItemId, quantity: 3 }] },
    })
    expect(order.status).toBe(201)
    const id = order.body.items[0]!.orderItemId
    const paid = await call('../../server/api/payments/index.post', {
      method: 'POST', staff: waiter, body: { ticketKey: 't-3', orderItemIds: [id], quantities: { [id]: 2 } },
    })
    expect(paid.status).toBe(201)
    await call('../../server/api/deposit-returns/index.post', { method: 'POST', staff: waiter, body: { unitCents: 200, quantity: 1 } })
    await call('../../server/api/cash/session.post', { method: 'POST', staff: admin, body: { openingCents: 1000 } })
    const paidId = one(`SELECT order_item_id AS id FROM payment_items`)
    const refund = await call('../../server/api/admin/order-items/[id]/refund.post', {
      method: 'POST', staff: admin, params: { id: paidId }, body: { reason: 'spilled' },
    })
    expect(refund.status).toBe(201)
    const guest = await call<{ eventId: string }>('../../server/api/session.post', {
      method: 'POST', url: '/api/session?tenant=other', body: { tableNo: 4, pin: 'DEMO1' },
    })
    expect(guest.body.eventId).toBe(other.eventId)

    expect(countsOfFirst()).toEqual(before)
    for (const t of ['orders', 'order_items', 'payments', 'payment_items', 'cash_sessions', 'deposit_returns', 'refunds', 'guest_sessions', 'audit_log']) {
      const n = (ctx.mem.public.one(`SELECT count(*)::int AS n FROM ${t} WHERE tenant_id = '${OTHER}'`) as { n: number }).n
      expect(n, t).toBeGreaterThan(0)
    }
  })

  it('lists and creates only its own events and staff', async () => {
    const events = await call<{ events: Array<{ id: string }> }>('../../server/api/admin/events/index.get', { staff: other.admin })
    expect(events.body.events.map((e) => e.id)).toEqual([other.eventId])
    const staff = await call<{ staff: Array<{ id: string }> }>('../../server/api/admin/staff/index.get', { staff: other.admin })
    expect(staff.body.staff.map((s) => s.id).sort()).toEqual([other.admin.staffId, other.waiter.staffId].sort())

    const copy = await call('../../server/api/admin/events/index.post', {
      method: 'POST', staff: other.admin, body: { name: 'Copy', pinCode: 'COPY1', tableRangeFrom: 1, tableRangeTo: 5, copyFromId: first.eventId },
    })
    expect(copy.status).toBe(404)
    const created = await call<{ id: string }>('../../server/api/admin/events/index.post', {
      method: 'POST', staff: other.admin, body: { name: 'Next', pinCode: 'NEXT1', tableRangeFrom: 1, tableRangeTo: 5 },
    })
    expect(created.status).toBe(201)
    expect(ctx.mem.public.one(`SELECT tenant_id FROM events WHERE name = 'Next'`)).toEqual({ tenant_id: OTHER })
  })

  it('answers 404 for admin ids of the first tenant', async () => {
    const paths = [
      `/api/admin/events/${first.eventId}`,
      `/api/admin/events/${first.eventId}/menu-items`,
      `/api/admin/menu-items/${first.menuItemIds[0]}`,
      `/api/admin/staff/${first.staffId}`,
    ]
    for (const url of paths) {
      const r = await call('../../server/middleware/tenant-scope', { method: 'PATCH', staff: other.admin, url })
      expect(r.status, url).toBe(404)
    }
    const own = await call('../../server/middleware/tenant-scope', { method: 'PATCH', staff: other.admin, url: `/api/admin/events/${other.eventId}` })
    expect(own.error).toBeUndefined()
  })

  it('signs staff in against their own tenant only', async () => {
    const bcrypt = (await import('bcryptjs')).default
    ctx.mem.public.none(`UPDATE staff SET password_hash = '${bcrypt.hashSync('first-secret', 4)}' WHERE id = '${first.staffId}'`)
    ctx.mem.public.none(`UPDATE staff SET password_hash = '${bcrypt.hashSync('other-secret', 4)}' WHERE id = '${other.admin.staffId}'`)
    const login = (url: string, secret: string) => call<{ staffId: string }>('../../server/api/auth/login.post', {
      method: 'POST', url, body: { username: 'admin', secret, kind: 'password' },
    })
    expect((await login('/api/auth/login?tenant=other', 'other-secret')).body.staffId).toBe(other.admin.staffId)
    expect((await login('/api/auth/login?tenant=other', 'first-secret')).status).toBe(401)
    expect((await login('/api/auth/login', 'first-secret')).body.staffId).toBe(first.staffId)
    expect((await login('/api/auth/login?tenant=nope', 'other-secret')).status).toBe(404)
  })
})
