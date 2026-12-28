import { defineEventHandler } from 'h3'
import { eq } from 'drizzle-orm'
import { getDb } from '../db/client'
import { events, menuItems, orderItems, staff } from '../db/schema'
import { priceRules } from '../db/schema-pricing'
import { AppError, sendAppError } from '../lib/errors'
import { requestTenantId } from '../lib/tenant'

// Admin routes address a row by id (/api/admin/<kind>/<id>/...). A row of
// another tenant answers 404 here, before the route runs, so no admin route
// can act on it however it reads the id. Runs after auth.global.ts (Nitro
// orders middleware by file name). Routes outside /api/admin/ find their
// rows through the request's live event, which is already per tenant.
const TABLES = {
  'events': events,
  'menu-items': menuItems,
  'order-items': orderItems,
  'price-rules': priceRules,
  'staff': staff,
} as const

const ADMIN_ROW = /^\/api\/admin\/([a-z-]+)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/.?]|$)/i

export default defineEventHandler(async (event) => {
  const m = ADMIN_ROW.exec(event.path)
  if (!m || !event.context.auth?.staff) return
  const table = TABLES[m[1] as keyof typeof TABLES]
  if (!table) return
  try {
    const db = getDb()
    const row = (await db.select({ tenantId: table.tenantId }).from(table).where(eq(table.id, m[2]!)).limit(1))[0]
    // Unknown ids are left to the route, which answers its own 404.
    if (row && row.tenantId !== await requestTenantId(db, event)) {
      throw new AppError('NOT_FOUND', 404, 'Not found')
    }
  }
  catch (err) {
    sendAppError(event, err)
  }
})
