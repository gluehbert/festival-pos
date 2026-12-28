import { sql } from 'drizzle-orm'
import { check, foreignKey, pgTable, text, timestamp, uuid, varchar, type PgColumn } from 'drizzle-orm/pg-core'

// The club or restaurant that owns a set of events, staff and orders. Every
// table with operating data carries tenant_id; until requests carry their
// tenant (multi-tenant plan, phase 3) all rows belong to the first tenant,
// created by migration 0041, which the column default fills in.
export const DEFAULT_TENANT_ID = '00000000-0000-4000-8000-000000000001'

export const tenants = pgTable(
  'tenants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Short name in links (/b/<slug>/...); its format is checked where tenants are created.
    slug: varchar('slug', { length: 40 }).notNull().unique(),
    name: text('name').notNull(),
    kind: text('kind').notNull().default('club'),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('tenants_kind_chk', sql`${t.kind} IN ('club','gastro')`),
    check('tenants_status_chk', sql`${t.status} IN ('active','suspended')`),
  ],
)

export type Tenant = typeof tenants.$inferSelect

// The owning tenant of a row. The default keeps today's single-tenant code
// working unchanged and is dropped once every insert names its tenant.
export const tenantId = () => uuid('tenant_id').notNull().default(DEFAULT_TENANT_ID).references(() => tenants.id)

// A row and the parent it points at (event, order, payment, staff) belong to
// the same tenant: the parent's (id, tenant_id) is unique, and this foreign
// key on (parent_id, tenant_id) refuses a parent of another tenant.
export const sameTenant = (name: string, columns: [PgColumn, PgColumn], parent: [PgColumn, PgColumn]) =>
  foreignKey({ name, columns, foreignColumns: parent }).onDelete('cascade')
