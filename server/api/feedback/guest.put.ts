import { defineEventHandler, readBody } from 'h3'
import { getDb } from '../../db/client'
import { AppError, sendAppError } from '../../lib/errors'
import { assertCsrf } from '../../lib/csrf'
import { requireActiveEvent } from '../../lib/active-event'
import { assertLiveGuestSession } from '../../lib/guest-session'
import { putGuestFeedback, requireGuestFeedback } from '../../lib/guest-feedback'
import { GuestFeedbackSchema, PutGuestFeedbackSchema } from '../../lib/contracts/feedback'

// A guest rates the evening ("Wie war's?"), or changes the rating.
export default defineEventHandler(async (event) => {
  try {
    assertCsrf(event)
    const guest = event.context.guest
    if (!guest) throw new AppError('UNAUTHORIZED', 401, 'Guest session required')
    const input = PutGuestFeedbackSchema.parse(await readBody(event))
    const db = getDb()
    const ev = await requireActiveEvent(db)
    if (ev.id !== guest.eventId) throw new AppError('NOT_FOUND', 404, 'Active event not found')
    requireGuestFeedback(ev)
    await assertLiveGuestSession(db, guest)
    return GuestFeedbackSchema.parse(await putGuestFeedback(db, ev, guest, input))
  }
  catch (err) {
    sendAppError(event, err)
  }
})
