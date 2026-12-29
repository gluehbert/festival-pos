import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { call, insertStaff, type Role } from '../setup/call'
import type { AppFeedbackList } from '../../server/lib/contracts/feedback'
import { FEEDBACK_PER_HOUR } from '../../server/lib/app-feedback'

// "Feedback on the app": every helper can send a problem, an idea or praise;
// the admin reads the list and ticks messages off.
beforeAll(async () => {
  await installCommonMocks()
})

let ctx: RouteTestCtx
let seeded: { eventId: string; staffId: string }

const SEND = '../../server/api/feedback/app.post'
const LIST = '../../server/api/admin/feedback/index.get'
const DONE = '../../server/api/admin/feedback/[id]/done.post'

const body = (over: Record<string, unknown> = {}) => ({
  kind: 'problem', message: 'Die Bon-Liste springt beim Scrollen', path: '/staff/order', appVersion: '0.1.0', deviceClass: 'phone', ...over,
})
const send = (staffId: string, role: Role, over: Record<string, unknown> = {}) =>
  call(SEND, { method: 'POST', staff: { staffId, role }, body: body(over) })
const list = (staffId: string) => call<AppFeedbackList>(LIST, { staff: { staffId, role: 'admin' } })
const done = (staffId: string, id: string, value: boolean) =>
  call(DONE, { method: 'POST', staff: { staffId, role: 'admin' }, params: { id }, body: { done: value } })

describe('feedback on the app', () => {
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    const { seedEvent } = await import('../setup/pg-mem-db')
    seeded = seedEvent(ctx.mem, { tableRangeFrom: 1, tableRangeTo: 20 })
  })

  it('any helper sends it; the admin sees who, where and during which event', async () => {
    const anna = insertStaff('kitchen', 'anna')
    expect(await send(anna, 'kitchen', { kind: 'idea', message: '  Größere Knöpfe  ', errorCode: 'SERVER_ERROR' })).toMatchObject({ status: 200, body: { ok: true } })

    const res = await list(seeded.staffId)
    expect(res.status).toBe(200)
    expect(res.body.items).toEqual([expect.objectContaining({
      kind: 'idea', message: 'Größere Knöpfe', role: 'kitchen', username: 'anna', path: '/staff/order',
      deviceClass: 'phone', appVersion: '0.1.0', errorCode: 'SERVER_ERROR', eventName: expect.any(String), doneAt: null,
    })])
  })

  it('works between events too, without one', async () => {
    ctx.mem.public.none(`UPDATE events SET is_active = false`)
    const waiter = insertStaff('waiter')
    expect((await send(waiter, 'waiter')).status).toBe(200)
    expect((await list(seeded.staffId)).body.items[0]).toMatchObject({ eventName: null })
  })

  it('refuses empty, overlong or odd input', async () => {
    const waiter = insertStaff('waiter')
    expect((await send(waiter, 'waiter', { message: '   ' })).status).toBe(400)
    expect((await send(waiter, 'waiter', { message: 'x'.repeat(1001) })).status).toBe(400)
    expect((await send(waiter, 'waiter', { kind: 'complaint' })).status).toBe(400)
    expect((await send(waiter, 'waiter', { path: 'https://example.com/' })).status).toBe(400)
    expect((await send(waiter, 'waiter', { errorCode: '<b>' })).status).toBe(400)
    expect((await list(seeded.staffId)).body.items).toEqual([])
  })

  it(`stops a helper after ${FEEDBACK_PER_HOUR} messages an hour`, async () => {
    const waiter = insertStaff('waiter')
    for (let i = 0; i < FEEDBACK_PER_HOUR; i++) expect((await send(waiter, 'waiter')).status).toBe(200)
    expect(await send(waiter, 'waiter')).toMatchObject({ status: 429, error: { code: 'RATE_LIMITED' } })
    // Someone else is not affected, and an hour later the helper may again.
    expect((await send(insertStaff('bar'), 'bar')).status).toBe(200)
    ctx.mem.public.none(`UPDATE app_feedback SET created_at = created_at - interval '61 minutes'`)
    expect((await send(waiter, 'waiter')).status).toBe(200)
  })

  it('needs a sign-in to send', async () => {
    expect((await call(SEND, { method: 'POST', body: body() })).status).toBe(401)
  })

  it('the admin ticks a message off and opens it again', async () => {
    await send(insertStaff('waiter'), 'waiter')
    const id = (await list(seeded.staffId)).body.items[0]!.id
    expect((await done(seeded.staffId, id, true)).status).toBe(200)
    expect((await list(seeded.staffId)).body.items[0]!.doneAt).toEqual(expect.any(String))
    expect((await done(seeded.staffId, id, false)).status).toBe(200)
    expect((await list(seeded.staffId)).body.items[0]!.doneAt).toBeNull()
    expect((await done(seeded.staffId, '00000000-0000-4000-8000-000000000000', true)).status).toBe(404)
    expect((await done(seeded.staffId, 'nope', true)).status).toBe(400)
  })

  it('keeps the message when the helper is deleted', async () => {
    const helper = insertStaff('cafe', 'gone')
    await send(helper, 'cafe', { kind: 'praise', message: 'Läuft super' })
    ctx.mem.public.none(`DELETE FROM staff WHERE id = '${helper}'`)
    expect((await list(seeded.staffId)).body.items[0]).toMatchObject({ username: null, role: 'cafe', message: 'Läuft super' })
  })
})
