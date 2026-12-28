import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { call } from '../setup/call'

// Data of an ended event must not be reachable through the live routes, even
// with its ids in hand. The same guarantee later keeps tenants apart.
beforeAll(async () => {
  await installCommonMocks()
})

let ctx: RouteTestCtx
let live: { eventId: string; staffId: string }
let old: { eventId: string; menuItemId: string; orderId: string; itemId: string; callId: string }

const one = (sql: string) => (ctx.mem.public.one(sql) as { id: string }).id

describe('ids of another event stay out of reach', () => {
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    const { seedEvent } = await import('../setup/pg-mem-db')
    live = seedEvent(ctx.mem)
    const eventId = one(`INSERT INTO events (name, pin_code, table_range_from, table_range_to, is_active)
      VALUES ('Old', 'OLD01', 1, 10, false) RETURNING id`)
    const menuItemId = one(`INSERT INTO menu_items (event_id, name_de, name_en, price_cents, category, station)
      VALUES ('${eventId}', 'Wurst', 'Sausage', 300, 'food', 'kitchen') RETURNING id`)
    const orderId = one(`INSERT INTO orders (event_id, table_no, kind, created_by_staff)
      VALUES ('${eventId}', 3, 'walkin', '${live.staffId}') RETURNING id`)
    const itemId = one(`INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price_cents, station)
      VALUES ('${orderId}', '${menuItemId}', 1, 300, 'kitchen') RETURNING id`)
    const callId = one(`INSERT INTO waiter_calls (event_id, table_no, reason) VALUES ('${eventId}', 3, 'order') RETURNING id`)
    old = { eventId, menuItemId, orderId, itemId, callId }
  })

  const admin = () => ({ staffId: live.staffId, role: 'admin' as const })

  it('answers 404 for every id of the ended event', async () => {
    const results = [
      await call('../../server/api/order-items/[id]/void.post', { method: 'POST', staff: admin(), params: { id: old.itemId }, body: { reason: 'not ordered' } }),
      await call('../../server/api/production/items/[id].patch', { method: 'PATCH', staff: admin(), params: { id: old.itemId }, body: { nextStatus: 'done' } }),
      await call('../../server/api/production/orders/[id]/done.post', { method: 'POST', staff: { ...admin(), role: 'kitchen' }, params: { id: old.orderId } }),
      await call('../../server/api/menu/[id]/availability.patch', { method: 'PATCH', staff: admin(), params: { id: old.menuItemId }, body: { isAvailable: false } }),
      await call('../../server/api/waiter-calls/[id]/ack.post', { method: 'POST', staff: admin(), params: { id: old.callId } }),
      await call('../../server/api/session.post', { method: 'POST', body: { eventId: old.eventId, tableNo: 3, pin: 'OLD01' } }),
    ]
    expect(results.map((r) => r.status)).toEqual([404, 404, 404, 404, 404, 404])

    const item = ctx.mem.public.one(`SELECT production_status, payment_status FROM order_items WHERE id='${old.itemId}'`)
    expect(item).toMatchObject({ production_status: 'pending', payment_status: 'unpaid' })
    const menu = ctx.mem.public.one(`SELECT is_available FROM menu_items WHERE id='${old.menuItemId}'`)
    expect(menu).toMatchObject({ is_available: true })
  })

  it('shows no walk-in ticket of the ended event and books no payment for it', async () => {
    const ticket = await call('../../server/api/tickets/[id].get', { staff: admin(), params: { id: `w-${old.orderId}` } })
    expect(ticket.status).toBe(404)

    const pay = await call('../../server/api/payments/index.post', {
      method: 'POST', staff: admin(), key: 'k1', body: { ticketKey: `w-${old.orderId}`, orderItemIds: [old.itemId] },
    })
    expect(pay.status).toBeGreaterThanOrEqual(400)
    const paid = ctx.mem.public.one(`SELECT count(*)::int AS n FROM payments`) as { n: number }
    expect(paid.n).toBe(0)
  })
})
