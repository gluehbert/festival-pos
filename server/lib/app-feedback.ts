import { and, count, desc, eq, gt } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Db } from '../db/client'
import { events, staff } from '../db/schema'
import { appFeedback } from '../db/schema-feedback'
import type { StaffJwtPayload } from './auth'
import type { AppFeedback, CreateAppFeedback } from './contracts/feedback'
import { AppError } from './errors'

// A helper sends at most this many messages an hour: enough for a bad
// evening, not enough to flood the admin's list.
export const FEEDBACK_PER_HOUR = 20
// The admin list shows this many, newest first.
const LIST_LIMIT = 500

const iso = (v: Date | string) => (v instanceof Date ? v : new Date(v)).toISOString()

export async function createAppFeedback(db: Db, sender: StaffJwtPayload, input: CreateAppFeedback): Promise<void> {
  const since = new Date(Date.now() - 60 * 60 * 1000)
  const [sent] = await db.select({ n: count() }).from(appFeedback)
    .where(and(eq(appFeedback.staffId, sender.staffId), gt(appFeedback.createdAt, since)))
  if ((sent?.n ?? 0) >= FEEDBACK_PER_HOUR) throw new AppError('RATE_LIMITED', 429, 'Too much feedback in the last hour')
  const [live] = await db.select({ id: events.id }).from(events).where(eq(events.isActive, true)).limit(1)
  await db.insert(appFeedback).values({
    eventId: live?.id ?? null,
    staffId: sender.staffId,
    role: sender.role,
    ...input,
  })
}

export async function listAppFeedback(db: Db): Promise<AppFeedback[]> {
  const sender = alias(staff, 'sender')
  const rows = await db
    .select({ f: appFeedback, username: sender.username, eventName: events.name })
    .from(appFeedback)
    .leftJoin(sender, eq(sender.id, appFeedback.staffId))
    .leftJoin(events, eq(events.id, appFeedback.eventId))
    .orderBy(desc(appFeedback.createdAt))
    .limit(LIST_LIMIT)
  return rows.map(({ f, username, eventName }) => ({
    id: f.id,
    kind: f.kind as AppFeedback['kind'],
    message: f.message,
    path: f.path,
    appVersion: f.appVersion,
    deviceClass: f.deviceClass as AppFeedback['deviceClass'],
    errorCode: f.errorCode,
    role: f.role,
    username: username ?? null,
    eventName: eventName ?? null,
    createdAt: iso(f.createdAt),
    doneAt: f.doneAt === null ? null : iso(f.doneAt),
  }))
}

export async function setFeedbackDone(db: Db, id: string, adminId: string, done: boolean): Promise<void> {
  const res = await db.update(appFeedback)
    .set(done ? { doneAt: new Date(), doneBy: adminId } : { doneAt: null, doneBy: null })
    .where(eq(appFeedback.id, id))
    .returning({ id: appFeedback.id })
  if (res.length === 0) throw new AppError('NOT_FOUND', 404, 'Feedback not found')
}
