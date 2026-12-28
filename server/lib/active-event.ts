import { eq } from 'drizzle-orm'
import type { Db } from '../db/client'
import { events, type Event } from '../db/schema'
import { AppError } from './errors'

// The one place that knows which event is live. Routes ask here instead of
// querying events.is_active themselves (tests/unit/active-event-lookups.test.ts
// keeps it that way), so scoping the lookup later changes a single file.
export async function findActiveEvent(db: Db): Promise<Event | undefined> {
  return (await db.select().from(events).where(eq(events.isActive, true)).limit(1))[0]
}

export async function requireActiveEvent(db: Db): Promise<Event> {
  const ev = await findActiveEvent(db)
  if (!ev) throw new AppError('NOT_FOUND', 404, 'No active event')
  return ev
}
