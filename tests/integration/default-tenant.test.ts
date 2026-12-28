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
