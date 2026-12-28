import { and, eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import type { Db } from '../db/client'
import { events, type Event } from '../db/schema'
import { tenants } from '../db/schema-tenant'
import { AppError } from './errors'
import { requestTenantId } from './tenant'

// The one place that knows which event is live: the live event of the
// request's tenant (lib/tenant.ts). Routes ask here instead of querying
// events.is_active themselves (tests/unit/active-event-lookups.test.ts keeps
// it that way). A suspended tenant has no live event.
export async function findActiveEvent(db: Db, event: H3Event): Promise<Event | undefined> {
  return await findActiveEventOf(db, await requestTenantId(db, event))
}

export async function findActiveEventOf(db: Db, tenantId: string): Promise<Event | undefined> {
  const rows = await db
    .select({ ev: events })
    .from(events)
    .innerJoin(tenants, eq(tenants.id, events.tenantId))
    .where(and(eq(events.tenantId, tenantId), eq(events.isActive, true), eq(tenants.status, 'active')))
    .limit(1)
  return rows[0]?.ev
}

export async function requireActiveEvent(db: Db, event: H3Event): Promise<Event> {
  const ev = await findActiveEvent(db, event)
  if (!ev) throw new AppError('NOT_FOUND', 404, 'No active event')
  return ev
}
