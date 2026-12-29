import { defineEventHandler, readBody, setResponseStatus } from 'h3'
import bcrypt from 'bcryptjs'
import { getDb } from '../../../db/client'
import { staff } from '../../../db/schema'
import { tenants } from '../../../db/schema-tenant'
import { AppError, isUniqueViolation, sendAppError } from '../../../lib/errors'
import { assertCsrf } from '../../../lib/csrf'
import { requirePlatformAdmin } from '../../../lib/rbac'
import { CreateTenantSchema } from '../../../lib/contracts/tenant'
import { BCRYPT_COST } from '../../../lib/staff-admin'
import { writeAudit } from '../../../lib/audit'
import { requestTenantId } from '../../../lib/tenant'
import { toTenantDto } from '../../../lib/tenant-admin'

// Creates a tenant with its first admin. The platform admin hands the
// password over in person; the new admin changes it under "My account".
export default defineEventHandler(async (event) => {
  try {
    assertCsrf(event)
    const me = requirePlatformAdmin(event)
    const input = CreateTenantSchema.parse(await readBody(event))
    const db = getDb()
    const ownTenant = await requestTenantId(db, event)
    const passwordHash = await bcrypt.hash(input.adminPassword, BCRYPT_COST)
    let row
    try {
      row = await db.transaction(async (tx) => {
        const created = (await tx.insert(tenants).values({ slug: input.slug, name: input.name, kind: input.kind }).returning())[0]!
        await tx.insert(staff).values({ tenantId: created.id, username: input.adminUsername, role: 'admin', passwordHash })
        // Logged with the platform admin's own tenant: the new tenant's log
        // starts with its own admin's work.
        await writeAudit(tx, {
          tenantId: ownTenant,
          action: 'tenant_create',
          staffId: me.staffId,
          targetKind: 'tenant',
          targetId: created.id,
          payload: { slug: created.slug, kind: created.kind, adminUsername: input.adminUsername },
        })
        return created
      })
    }
    catch (err) {
      if (isUniqueViolation(err)) throw new AppError('CONFLICT', 409, 'Slug already taken')
      throw err
    }
    setResponseStatus(event, 201)
    return toTenantDto(row)
  }
  catch (err) {
    sendAppError(event, err)
  }
})
