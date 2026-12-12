import { and, count, eq } from 'drizzle-orm'
import type { Db } from '../db/client'
import { staffJoinRequests } from '../db/schema-auth'
import { LiveNowSchema, type LiveNow } from './contracts/admin'
import { loadEndCheck } from './event-end'
import { loadPaymentsByStaff } from './reports'

// "Right now" on the admin's overview of a live event: what was cashed (as in
// the report per waiter, rehearsal data left out), what is still open, what
// waits to be brought, and who waits at the join link.
export async function loadLiveNow(db: Db, eventId: string): Promise<LiveNow> {
  const [check, perStaff, waiting] = await Promise.all([
    loadEndCheck(db, eventId),
    loadPaymentsByStaff(db, eventId),
    db.select({ n: count() }).from(staffJoinRequests)
      .where(and(eq(staffJoinRequests.eventId, eventId), eq(staffJoinRequests.status, 'pending'))),
  ])
  return LiveNowSchema.parse({
    takenCents: perStaff.reduce((sum, r) => sum + r.totalCents, 0),
    openTables: { count: check.openTables.count, totalCents: check.openTables.totalCents },
    undeliveredItems: check.undeliveredItems,
    waitingHelpers: Number(waiting[0]?.n ?? 0),
  })
}
