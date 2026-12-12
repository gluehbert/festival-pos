import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { call, insertStaff, type Role } from '../setup/call'

beforeAll(async () => {
  await installCommonMocks()
})

let ctx: RouteTestCtx
let seeded: { eventId: string; menuItemIds: string[]; staffId: string }

const API = '../../server/api'
const as = (staffId: string, role: Role) => ({ staffId, role })
type Live = { takenCents: number; openTables: { count: number; totalCents: number }; undeliveredItems: number; waitingHelpers: number }
const live = (staffId = seeded.staffId, role: Role = 'admin') =>
  call<Live>(`${API}/admin/events/[id]/live.get`, { staff: as(staffId, role), params: { id: seeded.eventId } })

describe('"Right now" on the live event', () => {
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    const { seedEvent } = await import('../setup/pg-mem-db')
    seeded = seedEvent(ctx.mem, { tableRangeFrom: 1, tableRangeTo: 12 })
  })

  it('adds up collected money, open tables, items to bring and helpers waiting', async () => {
    expect((await live()).body).toEqual({ takenCents: 0, openTables: { count: 0, totalCents: 0 }, undeliveredItems: 0, waitingHelpers: 0 })

    const anna = insertStaff('waiter', 'anna')
    const order = async (tableNo: number) => (await call<{ orderId: string }>(`${API}/orders/index.post`, {
      method: 'POST', staff: as(anna, 'waiter'), body: { tableNo, mode: 'staff_table', items: [{ menuItemId: seeded.menuItemIds[0]!, quantity: 2 }] },
    })).body.orderId
    const o3 = await order(3)
    await order(4)
    await call(`${API}/production/orders/[id]/done.post`, { method: 'POST', staff: as(insertStaff('kitchen'), 'kitchen'), params: { id: o3 } })
    const open = (await live()).body
    expect(open.openTables.count).toBe(2)
    expect(open.undeliveredItems).toBeGreaterThan(0)

    const items = (await call<{ items: Array<{ orderItemId: string }> }>(`${API}/tickets/[id].get`, { staff: as(anna, 'waiter'), params: { id: 't-4' } })).body.items
    const paid = await call<{ totalCents: number }>(`${API}/payments/index.post`, {
      method: 'POST', staff: as(anna, 'waiter'), body: { ticketKey: 't-4', orderItemIds: items.map((i) => i.orderItemId) },
    })
    ctx.mem.public.none(`UPDATE events SET join_code = 'JOINCODE123' WHERE id = '${seeded.eventId}'`)
    await call(`${API}/join/index.post`, { method: 'POST', body: { code: 'JOINCODE123', name: 'Lisa' } })

    const after = (await live()).body
    expect(after.takenCents).toBe(paid.body.totalCents)
    expect(after.openTables).toEqual({ count: 1, totalCents: open.openTables.totalCents - paid.body.totalCents })
    expect(after.waitingHelpers).toBe(1)
  })

  it('is for the admin only', async () => {
    expect((await live(insertStaff('lead'), 'lead')).status).toBe(403)
  })
})
