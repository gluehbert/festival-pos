import { getCookie, getQuery, type H3Event } from 'h3'
import { and, eq, sql, type SQL } from 'drizzle-orm'
import type { Db } from '../db/client'
import type { Tx } from './audit'
import { events } from '../db/schema'
import { DEFAULT_TENANT_ID, tenants } from '../db/schema-tenant'
import { AppError } from './errors'
import { TenantSlugSchema } from './contracts/tenant'

declare module 'h3' {
  interface H3EventContext {
    tenantId?: string
  }
}

export const TENANT_COOKIE = 'pos_tenant'

// Which tenant a request works for. Staff carry it in their account, guests
// in their session; requests without either (menu, branding, guest sign-in,
// staff login) name it as ?tenant=<slug>, or the device remembers it from
// the last /b/<slug>/ link it opened. Links and QR codes printed before
// tenants existed have no slug and belong to the first tenant.
export async function requestTenantId(db: Db, event: H3Event): Promise<string> {
  if (event.context.tenantId) return event.context.tenantId
  const staff = event.context.auth?.staff
  const guest = event.context.guest
  let id: string
  if (staff) id = staff.tenantId ?? DEFAULT_TENANT_ID
  else if (guest?.tenantId) id = guest.tenantId
  else if (guest) id = await lookupTenantOfEvent(db, guest.eventId)
  else id = await tenantBySlug(db, getQuery(event).tenant ?? getCookie(event, TENANT_COOKIE))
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
  const row = await activeTenant(db, slug)
  if (!row) throw new AppError('NOT_FOUND', 404, 'Unknown tenant')
  return row.id
}

export async function activeTenant(db: Db, slug: unknown): Promise<{ id: string; slug: string } | undefined> {
  const parsed = TenantSlugSchema.safeParse(slug)
  if (!parsed.success) return undefined
  return (await db.select({ id: tenants.id, slug: tenants.slug }).from(tenants)
    .where(and(eq(tenants.slug, parsed.data), eq(tenants.status, 'active'))).limit(1))[0]
}

// The tenant of an event as a value inside an INSERT, for code that holds
// only the event id; the composite foreign keys check it anyway.
export function tenantOfEvent(eventId: string): SQL<string> {
  return sql<string>`(select ${events.tenantId} from ${events} where ${events.id} = ${eventId})`
}

type TxConfig = Parameters<Db['transaction']>[1]

// A transaction that the database itself keeps inside one tenant: row level
// security (migration 0046) hides other tenants' rows and refuses writes for
// them while app.tenant_id is set. Outside such a transaction nothing is set
// and the policies let everything through, for the few places that work
// across tenants (sign-in lookups, the platform, the nightly sweep).
export async function inTenant<T>(db: Db, tenantId: string | SQL<string>, fn: (tx: Tx) => Promise<T>, config?: TxConfig): Promise<T> {
  return await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}::text, true)`)
    return await fn(tx)
  }, config)
}
