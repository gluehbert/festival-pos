import { getQuery, type H3Event } from 'h3'
import { and, eq, sql, type SQL } from 'drizzle-orm'
import type { Db } from '../db/client'
import { events } from '../db/schema'
import { DEFAULT_TENANT_ID, tenants } from '../db/schema-tenant'
import { AppError } from './errors'

declare module 'h3' {
  interface H3EventContext {
    tenantId?: string
  }
}

// Which tenant a request works for. Staff carry it in their account, guests
// in their session; requests without either (menu, branding, guest sign-in,
// staff login) name it as ?tenant=<slug>. Links and QR codes printed before
// tenants existed have no slug and belong to the first tenant.
export async function requestTenantId(db: Db, event: H3Event): Promise<string> {
  if (event.context.tenantId) return event.context.tenantId
  const staff = event.context.auth?.staff
  const guest = event.context.guest
  let id: string
  if (staff) id = staff.tenantId ?? DEFAULT_TENANT_ID
  else if (guest?.tenantId) id = guest.tenantId
  else if (guest) id = await lookupTenantOfEvent(db, guest.eventId)
  else id = await tenantBySlug(db, getQuery(event).tenant)
  event.context.tenantId = id
  return id
}

async function lookupTenantOfEvent(db: Db, eventId: string): Promise<string> {
  const row = (await db.select({ id: events.tenantId }).from(events).where(eq(events.id, eventId)).limit(1))[0]
  if (!row) throw new AppError('NOT_FOUND', 404, 'No active event')
  return row.id
}

async function tenantBySlug(db: Db, slug: unknown): Promise<string> {
  if (slug === undefined || slug === '') return DEFAULT_TENANT_ID
  const row = typeof slug === 'string'
    ? (await db.select({ id: tenants.id }).from(tenants).where(and(eq(tenants.slug, slug), eq(tenants.status, 'active'))).limit(1))[0]
    : undefined
  if (!row) throw new AppError('NOT_FOUND', 404, 'Unknown tenant')
  return row.id
}

// The tenant of an event as a value inside an INSERT, for code that holds
// only the event id; the composite foreign keys check it anyway.
export function tenantOfEvent(eventId: string): SQL<string> {
  return sql<string>`(select ${events.tenantId} from ${events} where ${events.id} = ${eventId})`
}
