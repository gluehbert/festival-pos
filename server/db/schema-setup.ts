import { sql } from 'drizzle-orm'
import { boolean, check, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { sameTenant, tenantId } from './schema-tenant'
import { events } from './schema'

// The guided setup of an event (lib/event-setup.ts), kept on the server so
// every admin device shows the same ticks. One row per event, created on the
// first write; not copied by "Einrichten wie".
export const eventSetup = pgTable('event_setup', {
  tenantId: tenantId(),
  eventId: uuid('event_id').primaryKey().references(() => events.id, { onDelete: 'cascade' }),
  // Steps the admin went past with "Weiter" (keys of app/utils/setup-steps.ts).
  confirmed: jsonb('confirmed').$type<string[]>().notNull().default([]),
  qrDownloadedAt: timestamp('qr_downloaded_at', { withTimezone: true }),
  // Last rehearsal that ended with at least one test order.
  trialHeldAt: timestamp('trial_held_at', { withTimezone: true }),
}, (t) => [
  sameTenant('event_setup_event_tenant_fk', [t.eventId, t.tenantId], [events.id, events.tenantId]),
])

export const eventAssets = pgTable( // logo, dark-mode logo, flyer as base64: no file storage; size capped on upload
  'event_assets',
  {
    tenantId: tenantId(),
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    contentType: text('content_type').notNull(),
    dataBase64: text('data_base64').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: text('sha256').notNull(),
    fitsDark: boolean('fits_dark'), // logo: no light plate in dark mode (lib/logo-analysis.ts); NULL = unchecked
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    sameTenant('event_assets_event_tenant_fk', [t.eventId, t.tenantId], [events.id, events.tenantId]),
    uniqueIndex('event_assets_event_kind_uq').on(t.eventId, t.kind),
    check('event_assets_kind_chk', sql`${t.kind} IN ('logo','logo_dark','flyer')`),
  ],
)
