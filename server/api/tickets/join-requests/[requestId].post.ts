import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { getDb } from '../../../db/client'
import { AppError, sendAppError } from '../../../lib/errors'
import { assertCsrf } from '../../../lib/csrf'
import { requireRole, TABLE_LEAD_ROLES } from '../../../lib/rbac'
import { requireActiveEvent } from '../../../lib/active-event'
import { JoinDecisionSchema } from '../../../lib/contracts/join'
import { decideJoin } from '../../../lib/staff-join'

// Draft: the shift lead lets a helper in; only the admin hands out "shift lead".
export default defineEventHandler(async (event) => {
  try {
    assertCsrf(event)
    const me = requireRole(event, TABLE_LEAD_ROLES)
    const input = JoinDecisionSchema.parse(await readBody(event))
    if (me.role !== 'admin' && input.role === 'lead') throw new AppError('FORBIDDEN', 403, 'Only an admin makes someone shift lead')
    const db = getDb()
    const ev = await requireActiveEvent(db)
    await decideJoin(db, ev, getRouterParam(event, 'requestId') ?? '', input, me.staffId)
    return { ok: true as const }
  }
  catch (err) {
    sendAppError(event, err)
  }
})
