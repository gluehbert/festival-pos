import { and, eq } from 'drizzle-orm'
import { defineEventHandler, readBody, setResponseStatus } from 'h3'
import { getDb } from '../../../db/client'
import { events } from '../../../db/schema'
import { AppError, sendAppError } from '../../../lib/errors'
import { assertCsrf } from '../../../lib/csrf'
import { requireRole } from '../../../lib/rbac'
import { CreateEventSchema } from '../../../lib/contracts/admin'
import { toEventDto } from '../../../lib/events'
import { writeAudit } from '../../../lib/audit'
import { copyEventSetup } from '../../../lib/event-copy'
import { inTenant, requestTenantId } from '../../../lib/tenant'

export default defineEventHandler(async (event) => {
  try {
    assertCsrf(event)
    const admin = requireRole(event, ['admin'])
    const body = await readBody(event)
    const input = CreateEventSchema.parse(body)

    const db = getDb()
    const tenantId = await requestTenantId(db, event)
    if (input.copyFromId && (await db.select({ id: events.id }).from(events).where(and(eq(events.id, input.copyFromId), eq(events.tenantId, tenantId)))).length === 0) {
      throw new AppError('NOT_FOUND', 404, 'event to copy from not found')
    }
    let created
    try {
      created = await inTenant(db, await requestTenantId(db, event), async (tx) => {
        const row = (await tx
          .insert(events)
          .values({
            tenantId,
            name: input.name,
            pinCode: input.pinCode,
            tableRangeFrom: input.tableRangeFrom,
            tableRangeTo: input.tableRangeTo,
            startsOn: input.startsOn ?? null,
            endsOn: input.endsOn ?? null,
            isActive: false,
          })
          .returning())[0]!
        const copied = input.copyFromId ? await copyEventSetup(tx, input.copyFromId, row.id) : null
        // The guest PIN itself is not logged.
        await writeAudit(tx, {
          tenantId,
          action: 'event_create',
          staffId: admin.staffId,
          targetKind: 'event',
          targetId: row.id,
          payload: { name: row.name, tableRangeFrom: row.tableRangeFrom, tableRangeTo: row.tableRangeTo, startsOn: row.startsOn, endsOn: row.endsOn, copiedFrom: input.copyFromId ?? null, copiedMenuItems: copied?.menuItems ?? 0 },
        })
        return copied ? (await tx.select().from(events).where(eq(events.id, row.id)))[0]! : row
      })
    }
    catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase()
      if (msg.includes('unique') || msg.includes('duplicate')) {
        throw new AppError('CONFLICT', 409, 'pinCode already in use')
      }
      throw err
    }
    setResponseStatus(event, 201)
    return toEventDto(created, 0)
  }
  catch (err) {
    sendAppError(event, err)
  }
})
