import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { installCommonMocks, makeCtx, setCtx, type RouteTestCtx } from '../setup/route-mocks'
import { call, insertStaff, type Role } from '../setup/call'

beforeAll(async () => {
  await installCommonMocks()
})

let ctx: RouteTestCtx
let seeded: { eventId: string; staffId: string }
let lead: string

const API = '../../server/api'
const as = (staffId: string, role: Role) => ({ staffId, role })
type Pending = { id: string; name: string; rejoin: boolean }
const waiting = (staffId: string, role: Role = 'lead') =>
  call<{ pending: Pending[] }>(`${API}/tickets/join-requests/index.get`, { staff: as(staffId, role) })
const decide = (staffId: string, requestId: string, body: unknown, role: Role = 'lead') =>
  call(`${API}/tickets/join-requests/[requestId].post`, { method: 'POST', staff: as(staffId, role), params: { requestId }, body })
const accounts = () => ctx.mem.public.many(`SELECT username, role, is_active FROM staff WHERE event_id IS NOT NULL ORDER BY username`) as Array<{ username: string; role: string; is_active: boolean }>

async function requestToJoin(name: string): Promise<string> {
  const code = ctx.mem.public.one(`SELECT join_code FROM events WHERE id = '${seeded.eventId}'`) as { join_code: string }
  const r = await call(`${API}/join/index.post`, { method: 'POST', body: { code: code.join_code, name } })
  expect(r.status).toBeLessThan(300)
  return (await waiting(lead)).body.pending.find((p) => p.name === name)!.id
}

describe('the shift lead lets helpers in from the service screen', () => {
  beforeEach(async () => {
    ctx = await makeCtx()
    setCtx(ctx)
    const { seedEvent } = await import('../setup/pg-mem-db')
    seeded = seedEvent(ctx.mem)
    ctx.mem.public.none(`UPDATE events SET join_code = 'JOINCODE123' WHERE id = '${seeded.eventId}'`)
    lead = insertStaff('lead', 'lea')
  })

  it('lists who waits and lets them in with a role, or turns them away', async () => {
    const lisa = await requestToJoin('Lisa')
    const tom = await requestToJoin('Tom')
    expect((await waiting(lead)).body.pending.map((p) => p.name)).toEqual(['Lisa', 'Tom'])

    expect((await decide(lead, lisa, { decision: 'approve', role: 'kitchen' })).status).toBe(200)
    expect((await decide(lead, tom, { decision: 'reject' })).status).toBe(200)
    expect((await waiting(lead)).body.pending).toEqual([])
    expect(accounts()).toContainEqual({ username: 'Lisa', role: 'kitchen', is_active: true })
    expect(accounts().some((a) => a.username === 'Tom')).toBe(false)
    // Decided once is decided.
    expect((await decide(lead, lisa, { decision: 'approve', role: 'waiter' })).status).toBe(409)
  })

  it('leaves "shift lead" and switched-off or shift-lead accounts to the admin', async () => {
    const lisa = await requestToJoin('Lisa')
    const refused = await decide(lead, lisa, { decision: 'approve', role: 'lead' })
    expect(refused.status).toBe(403)
    expect((await decide(seeded.staffId, lisa, { decision: 'approve', role: 'lead' }, 'admin')).status).toBe(200)

    // Lisa (now shift lead) and a switched-off Max on a new phone.
    const max = insertStaff('waiter', 'Max')
    ctx.mem.public.none(`UPDATE staff SET is_active = false, event_id = '${seeded.eventId}' WHERE id = '${max}'`)
    const again = await requestToJoin('Lisa')
    const maxAgain = await requestToJoin('Max')
    expect((await decide(lead, again, { decision: 'approve', role: 'waiter' })).status).toBe(403)
    expect((await decide(lead, maxAgain, { decision: 'approve', role: 'waiter' })).status).toBe(403)
    expect(accounts()).toContainEqual({ username: 'Lisa', role: 'lead', is_active: true })
    expect(accounts()).toContainEqual({ username: 'Max', role: 'waiter', is_active: false })
    // Turning away stays possible.
    expect((await decide(lead, maxAgain, { decision: 'reject' })).status).toBe(200)
  })

  it('is for the shift lead and the admin only, with CSRF and a valid id', async () => {
    const waiter = insertStaff('waiter', 'wim')
    expect((await waiting(waiter, 'waiter')).status).toBe(403)
    expect((await waiting(seeded.staffId, 'admin')).status).toBe(200)
    const lisa = await requestToJoin('Lisa')
    expect((await decide(waiter, lisa, { decision: 'approve', role: 'waiter' }, 'waiter')).status).toBe(403)
    expect((await decide(lead, 'nope', { decision: 'approve', role: 'waiter' })).status).toBe(400)
  })
})
