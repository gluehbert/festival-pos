import { sql } from 'drizzle-orm'
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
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
