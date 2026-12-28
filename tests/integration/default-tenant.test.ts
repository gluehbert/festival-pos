import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { DEFAULT_TENANT_ID } from '../../server/db/schema-tenant'

// Until requests carry their tenant, every row lands on the first tenant,
// which the migrations create.
beforeAll(async () => {
  await installCommonMocks()
})

let ctx: RouteTestCtx

describe('default tenant', () => {
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
  })

  it('exists after the migrations', () => {
    const t = ctx.mem.public.one(`SELECT slug, kind, status FROM tenants WHERE id='${DEFAULT_TENANT_ID}'`)
    expect(t).toMatchObject({ slug: 'main', kind: 'club', status: 'active' })
  })

  it('owns rows written without a tenant, down to order items', async () => {
    const { seedEvent } = await import('../setup/pg-mem-db')
    const seeded = seedEvent(ctx.mem)
    const orderId = (ctx.mem.public.one(`INSERT INTO orders (event_id, table_no, kind, created_by_staff)
      VALUES ('${seeded.eventId}', 1, 'walkin', '${seeded.staffId}') RETURNING id`) as { id: string }).id
    ctx.mem.public.none(`INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price_cents, station)
      VALUES ('${orderId}', '${seeded.menuItemIds[0]}', 1, 350, 'kitchen')`)
    for (const table of ['events', 'staff', 'menu_items', 'orders', 'order_items']) {
      const r = ctx.mem.public.one(`SELECT count(*)::int AS n FROM ${table} WHERE tenant_id <> '${DEFAULT_TENANT_ID}'`) as { n: number }
      expect(r.n, table).toBe(0)
    }
  })

  it('refuses a tenant id that does not exist', async () => {
    expect(() => ctx.mem.public.none(`INSERT INTO events (tenant_id, name, pin_code, table_range_from, table_range_to)
      VALUES ('00000000-0000-4000-8000-0000000000ff', 'X', 'X1', 1, 2)`)).toThrow()
  })
})

describe('a second tenant', () => {
  const OTHER = '00000000-0000-4000-8000-000000000002'
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    ctx.mem.public.none(`INSERT INTO tenants (id, slug, name) VALUES ('${OTHER}', 'other', 'Other club')`)
  })

  it('may reuse login names, guest PIN and have its own live event', async () => {
    const { seedEvent } = await import('../setup/pg-mem-db')
    seedEvent(ctx.mem) // live event 'DEMO1' and staff 'admin' of the first tenant
    ctx.mem.public.none(`INSERT INTO events (tenant_id, name, pin_code, table_range_from, table_range_to, is_active)
      VALUES ('${OTHER}', 'Other fest', 'DEMO1', 1, 5, true)`)
    ctx.mem.public.none(`INSERT INTO staff (tenant_id, username, password_hash, role) VALUES ('${OTHER}', 'admin', 'h', 'admin')`)
    const n = ctx.mem.public.one(`SELECT count(*)::int AS n FROM events WHERE is_active`) as { n: number }
    expect(n.n).toBe(2)
  })

  it('still refuses a second live event, PIN or login name within one tenant', async () => {
    const { seedEvent } = await import('../setup/pg-mem-db')
    seedEvent(ctx.mem)
    expect(() => ctx.mem.public.none(`INSERT INTO events (name, pin_code, table_range_from, table_range_to, is_active)
      VALUES ('Second', 'OTHER1', 1, 5, true)`)).toThrow()
    expect(() => ctx.mem.public.none(`INSERT INTO events (name, pin_code, table_range_from, table_range_to)
      VALUES ('Second', 'DEMO1', 1, 5)`)).toThrow()
    expect(() => ctx.mem.public.none(`INSERT INTO staff (username, password_hash, role) VALUES ('admin', 'h', 'waiter')`)).toThrow()
  })

  it('cannot attach rows to an event or order of another tenant', async () => {
    const { seedEvent } = await import('../setup/pg-mem-db')
    const seeded = seedEvent(ctx.mem)
    expect(() => ctx.mem.public.none(`INSERT INTO orders (tenant_id, event_id, table_no, kind, created_by_staff)
      VALUES ('${OTHER}', '${seeded.eventId}', 1, 'walkin', '${seeded.staffId}')`)).toThrow()
    expect(() => ctx.mem.public.none(`INSERT INTO menu_items (tenant_id, event_id, name_de, name_en, price_cents, category, station)
      VALUES ('${OTHER}', '${seeded.eventId}', 'X', 'X', 100, 'food', 'kitchen')`)).toThrow()
    const orderId = (ctx.mem.public.one(`INSERT INTO orders (event_id, table_no, kind, created_by_staff)
      VALUES ('${seeded.eventId}', 1, 'walkin', '${seeded.staffId}') RETURNING id`) as { id: string }).id
    expect(() => ctx.mem.public.none(`INSERT INTO order_items (tenant_id, order_id, menu_item_id, quantity, unit_price_cents, station)
      VALUES ('${OTHER}', '${orderId}', '${seeded.menuItemIds[0]}', 1, 350, 'kitchen')`)).toThrow()
  })
})
