import { defineEventHandler, setResponseHeader } from 'h3'
import { getDb } from '../../../../db/client'
import { sendAppError } from '../../../../lib/errors'
import { requireRole } from '../../../../lib/rbac'
import { eventIdParam, loadEvent } from '../../../../lib/events'
import { exportEvent } from '../../../../lib/event-export'
import { requestTenantId } from '../../../../lib/tenant'

export default defineEventHandler(async (event) => {
  try {
    requireRole(event, ['admin'])
    const db = getDb()
    const ev = await loadEvent(db, eventIdParam(event))
    const data = await exportEvent(db, ev.id, await requestTenantId(db, event))
    setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8')
    setResponseHeader(event, 'Content-Disposition', `attachment; filename="event-${ev.id}-${data.exportedAt.slice(0, 10)}.json"`)
    return JSON.stringify(data, null, 1)
  }
  catch (err) {
    sendAppError(event, err)
  }
})
