import { defineEventHandler } from 'h3'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { getDb } from '../../../db/client'
import { staff } from '../../../db/schema'
import { sendAppError } from '../../../lib/errors'
import { requireRole } from '../../../lib/rbac'
import { StaffListSchema } from '../../../lib/contracts/staff-admin'
import { toStaffDto } from '../../../lib/staff-admin'
import { requestTenantId } from '../../../lib/tenant'

export default defineEventHandler(async (event) => {
  try {
    requireRole(event, ['admin'])
    // Permanent staff only; helpers who joined by link are listed per event.
    const db = getDb()
    const tenantId = await requestTenantId(db, event)
    const rows = await db.select().from(staff).where(and(eq(staff.tenantId, tenantId), isNull(staff.eventId))).orderBy(asc(staff.username))
    return StaffListSchema.parse({ staff: rows.map(toStaffDto) })
  }
  catch (err) {
    sendAppError(event, err)
  }
})
