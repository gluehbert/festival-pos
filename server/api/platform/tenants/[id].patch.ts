import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../../../db/client'
import { DEFAULT_TENANT_ID, tenants } from '../../../db/schema-tenant'
import { AppError, sendAppError } from '../../../lib/errors'
import { assertCsrf } from '../../../lib/csrf'
import { requirePlatformAdmin } from '../../../lib/rbac'
import { UpdateTenantSchema } from '../../../lib/contracts/tenant'
import { writeAudit } from '../../../lib/audit'
import { requestTenantId } from '../../../lib/tenant'
import { toTenantDto } from '../../../lib/tenant-admin'

// Suspending a tenant signs its staff out on their next request and closes
// its guest links; its data stays untouched.
export default defineEventHandler(async (event) => {
  try {
    assertCsrf(event)
    const me = requirePlatformAdmin(event)
    const id = z.string().uuid().safeParse(getRouterParam(event, 'id'))
    if (!id.success) throw new AppError('VALIDATION', 400, 'Invalid tenant id')
    const input = UpdateTenantSchema.parse(await readBody(event))
    // The platform admins' own tenant: suspending it would lock them out.
    if (id.data === DEFAULT_TENANT_ID && input.status === 'suspended') {
      throw new AppError('CONFLICT', 409, 'The first tenant cannot be suspended')
    }
    const db = getDb()
    const ownTenant = await requestTenantId(db, event)
    const row = await db.transaction(async (tx) => {
      const before = (await tx.select().from(tenants).where(eq(tenants.id, id.data)).limit(1))[0]
      if (!before) throw new AppError('NOT_FOUND', 404, 'Tenant not found')
      const updated = (await tx.update(tenants).set({ status: input.status }).where(eq(tenants.id, id.data)).returning())[0]!
      await writeAudit(tx, {
        tenantId: ownTenant,
        action: 'tenant_update',
        staffId: me.staffId,
        targetKind: 'tenant',
        targetId: id.data,
        payload: { status: { from: before.status, to: updated.status } },
      })
      return updated
    })
    return toTenantDto(row)
  }
  catch (err) {
    sendAppError(event, err)
  }
})
