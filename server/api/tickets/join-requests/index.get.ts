import { defineEventHandler } from 'h3'
import { getDb } from '../../../db/client'
import { sendAppError } from '../../../lib/errors'
import { requireRole, TABLE_LEAD_ROLES } from '../../../lib/rbac'
import { requireActiveEvent } from '../../../lib/active-event'
import { joinOverview } from '../../../lib/staff-join'

// Draft: helpers waiting at the join link, for the shift lead on the service screen.
export default defineEventHandler(async (event) => {
  try {
    requireRole(event, TABLE_LEAD_ROLES)
    const db = getDb()
    const ev = await requireActiveEvent(db)
    const { pending } = await joinOverview(db, ev, '')
    return { pending }
  }
  catch (err) {
    sendAppError(event, err)
  }
})
