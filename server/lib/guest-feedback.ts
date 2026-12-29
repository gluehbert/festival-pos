import { and, asc, eq, isNotNull, lt, inArray } from 'drizzle-orm'
import type { Db } from '../db/client'
import { events, type Event } from '../db/schema'
import { guestFeedback } from '../db/schema-feedback'
import type { GuestJwtPayload } from './auth'
import type { GuestFeedback, GuestFeedbackReport, GuestRating } from './contracts/feedback'
import { AppError } from './errors'
import { localHourOf } from './reports-wait'
import { escapeCsv } from './reports-csv'

// "Wie war's?": after paying, a guest rates the evening with one of three
// faces and may add a sentence. Anonymous, one rating per guest session,
// changeable while the session lasts. The sentence may still name someone,
// so it is deleted 90 days after the event (sweep); the face stays.
export const GUEST_COMMENT_RETENTION_DAYS = 90
const DAY_MS = 24 * 60 * 60 * 1000
const LABELS = { 1: 'bad', 2: 'okay', 3: 'good' } as const

const toDate = (v: Date | string) => (v instanceof Date ? v : new Date(v))

export function requireGuestFeedback(ev: Pick<Event, 'guestFeedbackEnabled'>): void {
  if (!ev.guestFeedbackEnabled) throw new AppError('FEATURE_OFF', 409, 'Guest ratings are switched off for this event')
}

export async function putGuestFeedback(
  db: Db,
  ev: Pick<Event, 'id' | 'trialMode'>,
  guest: GuestJwtPayload,
  input: { rating: GuestRating; comment?: string | null },
): Promise<GuestFeedback> {
  const [row] = await db.select().from(guestFeedback).where(eq(guestFeedback.guestSessionId, guest.sessionId)).limit(1)
  const comment = input.comment === undefined ? (row?.comment ?? null) : input.comment
  if (row) {
    await db.update(guestFeedback).set({ rating: input.rating, comment, updatedAt: new Date() }).where(eq(guestFeedback.id, row.id))
  }
  else {
    await db.insert(guestFeedback).values({
      eventId: ev.id,
      guestSessionId: guest.sessionId,
      tableNo: guest.tableNo,
      rating: input.rating,
      comment,
      isTrial: ev.trialMode,
    })
  }
  return { rating: input.rating, comment }
}

export async function loadGuestFeedbackReport(db: Db, eventId: string): Promise<GuestFeedbackReport> {
  const rows = await db.select().from(guestFeedback)
    .where(and(eq(guestFeedback.eventId, eventId), eq(guestFeedback.isTrial, false)))
    .orderBy(asc(guestFeedback.createdAt))
  const empty = () => ({ bad: 0, okay: 0, good: 0 })
  const total = empty()
  const hours = new Map<string, ReturnType<typeof empty>>()
  for (const r of rows) {
    const label = LABELS[r.rating as GuestRating]
    total[label]++
    const hour = localHourOf(toDate(r.createdAt))
    const bucket = hours.get(hour) ?? empty()
    bucket[label]++
    hours.set(hour, bucket)
  }
  return {
    total,
    perHour: [...hours].map(([hour, counts]) => ({ hour, ...counts })),
    comments: rows.filter((r) => r.comment !== null).reverse().map((r) => ({
      createdAt: toDate(r.createdAt).toISOString(),
      tableNo: r.tableNo,
      rating: r.rating as GuestRating,
      comment: r.comment!,
    })),
  }
}

// One line per rating, for the spreadsheet; same layout as the other report CSVs.
export async function guestFeedbackCsv(db: Db, eventId: string): Promise<string> {
  const rows = await db.select().from(guestFeedback)
    .where(and(eq(guestFeedback.eventId, eventId), eq(guestFeedback.isTrial, false)))
    .orderBy(asc(guestFeedback.createdAt))
  const lines = ['hourEuropeBerlin;table;rating;comment']
  for (const r of rows) {
    lines.push([localHourOf(toDate(r.createdAt)).replace('T', ' '), r.tableNo, LABELS[r.rating as GuestRating], r.comment].map(escapeCsv).join(';'))
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

// Called by the sweep: sentences of events that ended 90 days ago go.
export async function deleteOldGuestComments(db: Db, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - GUEST_COMMENT_RETENTION_DAYS * DAY_MS)
  const cleared = await db.update(guestFeedback)
    .set({ comment: null })
    .where(and(
      isNotNull(guestFeedback.comment),
      inArray(guestFeedback.eventId, db.select({ id: events.id }).from(events).where(lt(events.deactivatedAt, cutoff))),
    ))
    .returning({ id: guestFeedback.id })
  return cleared.length
}
