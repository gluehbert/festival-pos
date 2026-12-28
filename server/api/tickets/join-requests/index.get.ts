import { defineEventHandler } from 'h3'
import { getDb } from '../../../db/client'
import { sendAppError } from '../../../lib/errors'
import { requireRole, TABLE_LEAD_ROLES } from '../../../lib/rbac'
import { requireActiveEvent } from '../../../lib/active-event'
import { JoinWaitingSchema } from '../../../lib/contracts/join'
import { joinOverview } from '../../../lib/staff-join'

// Helpers waiting at the join link of the live event, for the shift lead's
// service screen (the admin's event page has the full overview).
export default defineEventHandler(async (event) => {
  try {
    requireRole(event, TABLE_LEAD_ROLES)
    const db = getDb()
    const ev = await requireActiveEvent(db, event)
    const { pending } = await joinOverview(db, ev, '')
    return JoinWaitingSchema.parse({ pending })
  }
  catch (err) {
    sendAppError(event, err)
  }
})
