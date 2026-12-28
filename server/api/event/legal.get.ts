import { defineEventHandler, setResponseHeader } from 'h3'
import { getDb } from '../../db/client'
import { sendAppError } from '../../lib/errors'
import { LegalTextsSchema } from '../../lib/contracts/branding'
import { findActiveEvent } from '../../lib/active-event'

// Public: Impressum and Datenschutz of the active event, as plain text.
export default defineEventHandler(async (event) => {
  try {
    const ev = await findActiveEvent(getDb(), event)
    setResponseHeader(event, 'Cache-Control', 'public, s-maxage=60')
    return LegalTextsSchema.parse({
      eventName: ev?.name ?? null,
      imprintText: ev?.imprintText ?? null,
      privacyText: ev?.privacyText ?? null,
    })
  }
  catch (err) {
    sendAppError(event, err)
  }
})
