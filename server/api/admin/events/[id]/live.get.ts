import { defineEventHandler } from 'h3'
import { getDb } from '../../../../db/client'
import { sendAppError } from '../../../../lib/errors'
import { requireRole } from '../../../../lib/rbac'
import { eventIdParam, loadEvent } from '../../../../lib/events'
import { loadLiveNow } from '../../../../lib/event-live'

// "Right now" tiles on the overview of the live event.
export default defineEventHandler(async (event) => {
  try {
    requireRole(event, ['admin'])
    const id = eventIdParam(event)
    const db = getDb()
    await loadEvent(db, id)
    return await loadLiveNow(db, id)
  }
  catch (err) {
    sendAppError(event, err)
  }
})
