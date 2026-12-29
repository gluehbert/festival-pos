import { defineEventHandler, readBody } from 'h3'
import { getDb } from '../../db/client'
import { sendAppError } from '../../lib/errors'
import { assertCsrf } from '../../lib/csrf'
import { requireStaff } from '../../lib/rbac'
import { createAppFeedback } from '../../lib/app-feedback'
import { CreateAppFeedbackSchema } from '../../lib/contracts/feedback'
import { OkSchema } from '../../lib/contracts/staff'

// Any signed-in helper sends a problem, an idea or praise about the app.
export default defineEventHandler(async (event) => {
  try {
    assertCsrf(event)
    const sender = requireStaff(event)
    const input = CreateAppFeedbackSchema.parse(await readBody(event))
    await createAppFeedback(getDb(), sender, input)
    return OkSchema.parse({ ok: true })
  }
  catch (err) {
    sendAppError(event, err)
  }
})
