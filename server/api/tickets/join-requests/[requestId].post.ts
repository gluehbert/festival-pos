import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { getDb } from '../../../db/client'
import { AppError, sendAppError } from '../../../lib/errors'
import { assertCsrf } from '../../../lib/csrf'
import { requireRole, TABLE_LEAD_ROLES } from '../../../lib/rbac'
import { requireActiveEvent } from '../../../lib/active-event'
import { JoinDecisionSchema } from '../../../lib/contracts/join'
import { decideJoin } from '../../../lib/staff-join'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// The shift lead lets a waiting helper in (or turns them away) from the
// service screen. Making someone shift lead stays with the admin.
export default defineEventHandler(async (event) => {
  try {
    assertCsrf(event)
    const me = requireRole(event, TABLE_LEAD_ROLES)
    const requestId = getRouterParam(event, 'requestId') ?? ''
    if (!UUID_RE.test(requestId)) throw new AppError('VALIDATION', 400, 'Invalid request id')
    const input = JoinDecisionSchema.parse(await readBody(event))
    const db = getDb()
    const ev = await requireActiveEvent(db, event)
    await decideJoin(db, ev, requestId, input, me.staffId, me.role !== 'admin')
    return { ok: true as const }
  }
  catch (err) {
    sendAppError(event, err)
  }
})
