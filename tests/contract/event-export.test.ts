import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { call, insertStaff } from '../setup/call'

// An admin downloads everything an event booked as JSON: orders, payments,
// cash drawers and the names behind staff ids, without login secrets and
// without anything of another tenant.
beforeAll(async () => {
  await installCommonMocks()
})

const OTHER = '00000000-0000-4000-8000-000000000002'
let ctx: RouteTestCtx
let seeded: { eventId: string; staffId: string; menuItemIds: string[] }

interface Export {
  format: string
  event: { id: string }
  staff: Array<Record<string, unknown>>
  orders: unknown[]
  orderItems: unknown[]
  payments: unknown[]
  paymentItems: unknown[]
  cashSessions: unknown[]
}

describe('event export', () => {
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    const { seedEvent } = await import('../setup/pg-mem-db')
    seeded = seedEvent(ctx.mem)
    ctx.mem.public.none(`INSERT INTO tenants (id, slug, name) VALUES ('${OTHER}', 'other', 'Other')`)
    ctx.mem.public.none(`INSERT INTO staff (tenant_id, username, password_hash, role) VALUES ('${OTHER}', 'stranger', 'h', 'admin')`)
  })

  it('holds the bookings of the event and the names behind staff ids', async () => {
    const waiter = { staffId: insertStaff('waiter', 'anna'), role: 'waiter' as const }
    await call('../../server/api/cash/session.post', { method: 'POST', staff: waiter, body: { openingCents: 0 } })
    const order = await call<{ orderId: string; items: Array<{ orderItemId: string }> }>('../../server/api/orders/index.post', {
      method: 'POST', staff: waiter, body: { tableNo: 0, mode: 'walkin', items: [{ menuItemId: seeded.menuItemIds[1]!, quantity: 2 }] },
    })
    await call('../../server/api/payments/index.post', {
      method: 'POST', staff: waiter, body: { ticketKey: `w-${order.body.orderId}`, orderItemIds: [order.body.items[0]!.orderItemId] },
    })

    const r = await call<string>('../../server/api/admin/events/[id]/export.get', {
      staff: { staffId: seeded.staffId, role: 'admin' }, params: { id: seeded.eventId },
    })
    expect(r.status).toBe(200)
    const data = JSON.parse(r.body) as Export
    expect(data.format).toBe('festival-pos-event-export')
    expect(data.event.id).toBe(seeded.eventId)
    expect([data.orders.length, data.orderItems.length, data.payments.length, data.paymentItems.length, data.cashSessions.length])
      .toEqual([1, 1, 1, 1, 1])
    expect(data.staff.map((s) => s.username).sort()).toEqual(['admin', 'anna'])
    expect(r.body).not.toMatch(/password|pin_?hash|passwordHash|pinHash/i)
  })

  it('is for admins only', async () => {
    const waiter = { staffId: insertStaff('waiter'), role: 'waiter' as const }
    const r = await call('../../server/api/admin/events/[id]/export.get', { staff: waiter, params: { id: seeded.eventId } })
    expect(r.status).toBe(403)
  })
})
