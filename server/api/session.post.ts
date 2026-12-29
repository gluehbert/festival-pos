import { defineEventHandler, readBody } from 'h3'
import { sql } from 'drizzle-orm'
import { getDb } from '../db/client'
import { guestSessions } from '../db/schema'
import { guestScans } from '../db/schema-service'
import { AppError, sendAppError } from '../lib/errors'
import { GUEST_SESSION_MS, setGuestCookie, signGuestSession } from '../lib/auth'
import { assertGuestPinAllowed, clientIp, recordGuestPinFailure } from '../lib/login-throttle'
import { isValidTableKey, safeEqual } from '../lib/table-key'
import { CreateGuestSessionSchema, GuestSessionSchema } from '../lib/contracts/guest'
import { findActiveEvent } from '../lib/active-event'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const input = CreateGuestSessionSchema.parse(body)
    const db = getDb()

    // A QR code of an event that is no longer live counts as no event.
    const live = await findActiveEvent(db, event)
    const ev = live && (!input.eventId || input.eventId === live.id) ? live : undefined
    if (!ev) {
      throw new AppError('NOT_FOUND', 404, 'No active event')
    }
    if (input.tableNo < ev.tableRangeFrom || input.tableNo > ev.tableRangeTo) {
      throw new AppError(
        'VALIDATION',
        400,
        `Table number ${input.tableNo} is outside event range ${ev.tableRangeFrom}-${ev.tableRangeTo}`,
      )
    }

    const ip = clientIp(event)
    await assertGuestPinAllowed(db, ip)
    const authorized = input.key
      ? isValidTableKey(ev.id, input.tableNo, input.key)
      : safeEqual(ev.pinCode, input.pin ?? '')
    if (!authorized) {
      await recordGuestPinFailure(db, ip)
      throw new AppError('FORBIDDEN', 403, 'Invalid table code or event PIN')
    }

    const expiresAt = new Date(Date.now() + GUEST_SESSION_MS)
    const inserted = await db
      .insert(guestSessions)
      .values({ tenantId: ev.tenantId, eventId: ev.id, tableNo: input.tableNo, expiresAt })
      .returning({ id: guestSessions.id })

    const sessionId = inserted[0]!.id
    // Usage report: rehearsal sign-ins are not guests.
    if (!ev.trialMode) {
      await db
        .insert(guestScans)
        .values({ tenantId: ev.tenantId, eventId: ev.id, tableNo: input.tableNo, count: 1 })
        .onConflictDoUpdate({ target: [guestScans.eventId, guestScans.tableNo], set: { count: sql`${guestScans.count} + 1` } })
    }
    const token = await signGuestSession({ sessionId, eventId: ev.id, tableNo: input.tableNo, tenantId: ev.tenantId })
    setGuestCookie(event, token)

    return GuestSessionSchema.parse({
      sessionId,
      eventId: ev.id,
      tableNo: input.tableNo,
      expiresAt: expiresAt.toISOString(),
    })
  }
  catch (err) {
    sendAppError(event, err)
  }
})
