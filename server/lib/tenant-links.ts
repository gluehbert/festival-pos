import { setCookie, type H3Event } from 'h3'
import { eq } from 'drizzle-orm'
import type { Db } from '../db/client'
import { tenants } from '../db/schema-tenant'
import { cookieOptions } from './auth'
import { publicBaseUrl } from './public-url'
import { requestTenantId, TENANT_COOKIE } from './tenant'

const TENANT_MAX_AGE = 60 * 60 * 24 * 365

export function rememberTenant(event: H3Event, slug: string): void {
  setCookie(event, TENANT_COOKIE, slug, { ...cookieOptions(TENANT_MAX_AGE), sameSite: 'lax' })
}

// Where links for the request's tenant start: QR codes and join links carry
// the slug, so a phone that never saw the tenant lands in the right one.
export async function tenantLinkBase(db: Db, event: H3Event): Promise<string> {
  const id = await requestTenantId(db, event)
  const row = (await db.select({ slug: tenants.slug }).from(tenants).where(eq(tenants.id, id)).limit(1))[0]!
  return `${publicBaseUrl(event).replace(/\/+$/, '')}/b/${row.slug}`
}
