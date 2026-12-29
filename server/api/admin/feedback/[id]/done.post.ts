import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { getDb } from '../../../../db/client'
import { AppError, sendAppError } from '../../../../lib/errors'
import { assertCsrf } from '../../../../lib/csrf'
import { requireRole } from '../../../../lib/rbac'
import { setFeedbackDone } from '../../../../lib/app-feedback'
import { SetFeedbackDoneSchema } from '../../../../lib/contracts/feedback'
import { OkSchema } from '../../../../lib/contracts/staff'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// The admin ticks a message off as done, or opens it again.
export default defineEventHandler(async (event) => {
  try {
    assertCsrf(event)
    const admin = requireRole(event, ['admin'])
    const id = getRouterParam(event, 'id') ?? ''
    if (!UUID_RE.test(id)) throw new AppError('VALIDATION', 400, 'Invalid feedback id')
    const { done } = SetFeedbackDoneSchema.parse(await readBody(event))
    await setFeedbackDone(getDb(), id, admin.staffId, done)
    return OkSchema.parse({ ok: true })
  }
  catch (err) {
    sendAppError(event, err)
  }
})
