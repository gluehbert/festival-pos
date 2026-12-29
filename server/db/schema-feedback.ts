import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { events, staff } from './schema'

// "Feedback on the app" from helpers (lib/app-feedback.ts): a problem, an idea
// or praise, with what the app knows about where it happened. Read by admins.
export const appFeedback = pgTable(
  'app_feedback',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // The event that was live when it was sent; none between events.
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'set null' }),
    staffId: uuid('staff_id').references(() => staff.id, { onDelete: 'set null' }),
    role: text('role').notNull(),
    kind: text('kind').notNull(),
    message: text('message').notNull(),
    // Page path without query, app version and device class as sent by the browser.
    path: text('path').notNull(),
    appVersion: text('app_version').notNull(),
    deviceClass: text('device_class').notNull(),
    // Set when sent from an error message ("Problem melden").
    errorCode: text('error_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    doneAt: timestamp('done_at', { withTimezone: true }),
    doneBy: uuid('done_by').references(() => staff.id, { onDelete: 'set null' }),
  },
  (t) => [
    check('app_feedback_kind_chk', sql`${t.kind} IN ('problem','idea','praise')`),
    check('app_feedback_device_chk', sql`${t.deviceClass} IN ('phone','tablet','desktop')`),
    check('app_feedback_message_chk', sql`char_length(${t.message}) BETWEEN 1 AND 1000`),
    index('app_feedback_staff_created_idx').on(t.staffId, t.createdAt),
  ],
)

// "Wie war's?" from guests (lib/guest-feedback.ts): one rating per guest
// session, anonymous. No reference to the session row: sessions are swept,
// ratings stay with the event. The comment is deleted 90 days after the event.
export const guestFeedback = pgTable(
  'guest_feedback',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    guestSessionId: uuid('guest_session_id').notNull(),
    tableNo: integer('table_no').notNull(),
    rating: smallint('rating').notNull(), // 1 bad, 2 okay, 3 good
    comment: text('comment'),
    // Given during a rehearsal: left out of the report, deleted with the test data.
    isTrial: boolean('is_trial').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('guest_feedback_session_uq').on(t.guestSessionId),
    check('guest_feedback_rating_chk', sql`${t.rating} BETWEEN 1 AND 3`),
    check('guest_feedback_comment_chk', sql`char_length(${t.comment}) <= 300`),
  ],
)
