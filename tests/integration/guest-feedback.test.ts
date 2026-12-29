import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { call, insertGuest } from '../setup/call'
import type { GuestFeedbackReport } from '../../server/lib/contracts/feedback'

// "Wie war's?": a guest rates the evening with three faces and an optional
// sentence; one rating per guest session, changeable; the admin sees the
// counts, the hours and the sentences, without rehearsal ratings.
beforeAll(async () => {
  await installCommonMocks()
})

let ctx: RouteTestCtx
let seeded: { eventId: string; staffId: string }
type Guest = ReturnType<typeof insertGuest>

const PUT = '../../server/api/feedback/guest.put'
const REPORT = '../../server/api/admin/events/[id]/guest-feedback.get'
const TRIAL_DELETE = '../../server/api/admin/events/[id]/trial-data.delete'

const rate = (guest: Guest, body: Record<string, unknown>) => call<{ rating: number; comment: string | null }>(PUT, { method: 'PUT', guest, body })
const report = (url?: string) => call<GuestFeedbackReport | string>(REPORT, { staff: { staffId: seeded.staffId, role: 'admin' }, params: { id: seeded.eventId }, url })
const enable = () => ctx.mem.public.none(`UPDATE events SET guest_feedback_enabled = true`)

describe('guest ratings', () => {
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    const { seedEvent } = await import('../setup/pg-mem-db')
    seeded = seedEvent(ctx.mem, { tableRangeFrom: 1, tableRangeTo: 20 })
  })

  it('is off unless the admin switches it on', async () => {
    expect(await rate(insertGuest(seeded.eventId, 4), { rating: 3 })).toMatchObject({ status: 409, error: { code: 'FEATURE_OFF' } })
  })

  it('one rating per guest session: a face first, a sentence later, changeable', async () => {
    enable()
    const guest = insertGuest(seeded.eventId, 4)
    expect(await rate(guest, { rating: 2 })).toMatchObject({ status: 200, body: { rating: 2, comment: null } })
    expect((await rate(guest, { rating: 3, comment: '  Super Schnitzel  ' })).body).toEqual({ rating: 3, comment: 'Super Schnitzel' })
    // Changing the face keeps the sentence; an empty one removes it.
    expect((await rate(guest, { rating: 1 })).body).toEqual({ rating: 1, comment: 'Super Schnitzel' })
    expect((await rate(guest, { rating: 1, comment: '' })).body).toEqual({ rating: 1, comment: null })
    expect((ctx.mem.public.one(`SELECT COUNT(*)::int AS n FROM guest_feedback`) as { n: number }).n).toBe(1)
  })

  it('refuses odd input and ended sessions', async () => {
    enable()
    const guest = insertGuest(seeded.eventId, 4)
    expect((await rate(guest, { rating: 0 })).status).toBe(400)
    expect((await rate(guest, { rating: 4 })).status).toBe(400)
    expect((await rate(guest, { rating: 2, comment: 'x'.repeat(301) })).status).toBe(400)
    ctx.mem.public.none(`UPDATE guest_sessions SET expires_at = now() - interval '1 minute'`)
    expect((await rate(guest, { rating: 2 })).status).toBe(401)
    expect((await call(PUT, { method: 'PUT', body: { rating: 2 } })).status).toBe(401)
  })

  it('the admin sees counts, hours and sentences, newest first', async () => {
    enable()
    await rate(insertGuest(seeded.eventId, 1), { rating: 3, comment: 'Lecker' })
    await rate(insertGuest(seeded.eventId, 2), { rating: 3 })
    await rate(insertGuest(seeded.eventId, 3), { rating: 1, comment: 'Lange gewartet' })
    ctx.mem.public.none(`UPDATE guest_feedback SET created_at = created_at - interval '2 hours' WHERE table_no = 1`)

    const res = await report()
    expect(res.status).toBe(200)
    const body = res.body as GuestFeedbackReport
    expect(body.total).toEqual({ bad: 1, okay: 0, good: 2 })
    expect(body.perHour).toHaveLength(2)
    expect(body.perHour.reduce((n, h) => n + h.bad + h.okay + h.good, 0)).toBe(3)
    expect(body.comments.map((c) => [c.tableNo, c.rating, c.comment])).toEqual([[3, 1, 'Lange gewartet'], [1, 3, 'Lecker']])
  })

  it('exports a CSV that a spreadsheet cannot run as a formula', async () => {
    enable()
    await rate(insertGuest(seeded.eventId, 7), { rating: 2, comment: '=HYPERLINK("x"); ok' })
    const csv = (await report('/?format=csv')).body as string
    expect(csv.split('\r\n')[0]).toBe('\uFEFFhourEuropeBerlin;table;rating;comment')
    expect(csv).toContain(';7;okay;"\'=HYPERLINK(""x""); ok"')
  })

  it('leaves rehearsal ratings out and deletes them with the test data', async () => {
    enable()
    ctx.mem.public.none(`UPDATE events SET trial_mode = true`)
    await rate(insertGuest(seeded.eventId, 5), { rating: 1, comment: 'Test' })
    expect(((await report()).body as GuestFeedbackReport).total).toEqual({ bad: 0, okay: 0, good: 0 })
    await call(TRIAL_DELETE, { method: 'DELETE', staff: { staffId: seeded.staffId, role: 'admin' }, params: { id: seeded.eventId } })
    expect((ctx.mem.public.one(`SELECT COUNT(*)::int AS n FROM guest_feedback`) as { n: number }).n).toBe(0)
  })
})
