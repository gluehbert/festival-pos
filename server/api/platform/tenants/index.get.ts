import { defineEventHandler } from 'h3'
import { asc } from 'drizzle-orm'
import { getDb } from '../../../db/client'
import { tenants } from '../../../db/schema-tenant'
import { sendAppError } from '../../../lib/errors'
import { requirePlatformAdmin } from '../../../lib/rbac'
import { TenantsListSchema } from '../../../lib/contracts/tenant'
import { toTenantDto } from '../../../lib/tenant-admin'

export default defineEventHandler(async (event) => {
  try {
    requirePlatformAdmin(event)
    const rows = await getDb().select().from(tenants).orderBy(asc(tenants.name))
    return TenantsListSchema.parse({ tenants: rows.map(toTenantDto) })
  }
  catch (err) {
    sendAppError(event, err)
  }
})
