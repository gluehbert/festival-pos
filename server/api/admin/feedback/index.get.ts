import { defineEventHandler } from 'h3'
import { getDb } from '../../../db/client'
import { sendAppError } from '../../../lib/errors'
import { requireRole } from '../../../lib/rbac'
import { listAppFeedback } from '../../../lib/app-feedback'
import { AppFeedbackListSchema } from '../../../lib/contracts/feedback'

// The helpers' feedback on the app, newest first; open and done alike.
export default defineEventHandler(async (event) => {
  try {
    requireRole(event, ['admin'])
    return AppFeedbackListSchema.parse({ items: await listAppFeedback(getDb()) })
  }
  catch (err) {
    sendAppError(event, err)
  }
})
