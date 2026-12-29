import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { freshDatabase, testDatabaseUrl, type RealPg } from '../setup/real-pg'
import { inTenant } from '../../server/lib/tenant'
import { DEFAULT_TENANT_ID } from '../../server/db/schema-tenant'
import type { Db } from '../../server/db/client'

// Row level security keeps a transaction inside its tenant (migration 0046).
// The test database runs as a superuser, who skips every policy, so the
// checks switch to a plain role inside the transaction.
const url = testDatabaseUrl()
const OTHER = '00000000-0000-4000-8000-000000000002'
let real: RealPg
let db: Db

const rowsOf = async <T>(tx: { execute: Db['execute'] }, q: ReturnType<typeof sql>) => ((await tx.execute(q)) as unknown as { rows: T[] }).rows
const asApp = async (tx: { execute: Db['execute'] }) => { await tx.execute(sql`SET LOCAL ROLE pos_rls_probe`) }

describe.skipIf(!url)('tenant row level security', () => {
  beforeAll(async () => {
    real = await freshDatabase(url!)
    db = real.db as unknown as Db
    await db.execute(sql`DO $$ BEGIN CREATE ROLE pos_rls_probe NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$`)
    await db.execute(sql`GRANT USAGE ON SCHEMA public TO pos_rls_probe`)
    await db.execute(sql`GRANT ALL ON ALL TABLES IN SCHEMA public TO pos_rls_probe`)
    await db.execute(sql.raw(`INSERT INTO tenants (id, slug, name) VALUES ('${OTHER}', 'other', 'Other')`))
    await db.execute(sql.raw(`INSERT INTO events (tenant_id, name, pin_code, table_range_from, table_range_to)
      VALUES ('${DEFAULT_TENANT_ID}', 'First', 'P1', 1, 5), ('${OTHER}', 'Second', 'P2', 1, 5)`))
  })
  afterAll(async () => {
    await real?.pool.end()
  })

  it('is on, and forced on the owner, for every table with a tenant', async () => {
    const r = await rowsOf<{ relname: string; on: boolean; forced: boolean }>(db, sql`
      SELECT c.relname, c.relrowsecurity AS on, c.relforcerowsecurity AS forced
      FROM pg_class c JOIN information_schema.columns col ON col.table_name = c.relname AND col.column_name = 'tenant_id'
      WHERE col.table_schema = 'public' AND c.relkind = 'r'`)
    expect(r.length).toBeGreaterThanOrEqual(25)
    expect(r.filter((t) => !t.on || !t.forced).map((t) => t.relname)).toEqual([])
  })

  it('shows and changes only the transaction tenant\u2019s rows', async () => {
    await inTenant(db, OTHER, async (tx) => {
      await asApp(tx)
      expect((await rowsOf<{ name: string }>(tx, sql`SELECT name FROM events`)).map((e) => e.name)).toEqual(['Second'])
      const updated = await rowsOf(tx, sql`UPDATE events SET name = 'Hacked' WHERE name = 'First' RETURNING id`)
      expect(updated).toEqual([])
    })
  })

  it('refuses to write a row for another tenant', async () => {
    await expect(inTenant(db, OTHER, async (tx) => {
      await asApp(tx)
      await tx.execute(sql.raw(`INSERT INTO events (tenant_id, name, pin_code, table_range_from, table_range_to)
        VALUES ('${DEFAULT_TENANT_ID}', 'Sneaky', 'P3', 1, 5)`))
    })).rejects.toThrow()
  })

  it('takes the tenant from an event id inside the same transaction', async () => {
    const second = (await rowsOf<{ id: string }>(db, sql`SELECT id FROM events WHERE name = 'Second'`))[0]!.id
    const { tenantOfEvent } = await import('../../server/lib/tenant')
    await inTenant(db, tenantOfEvent(second), async (tx) => {
      await asApp(tx)
      expect((await rowsOf<{ name: string }>(tx, sql`SELECT name FROM events`)).map((e) => e.name)).toEqual(['Second'])
    })
  })

  it('lets everything through when no tenant is set', async () => {
    await db.transaction(async (tx) => {
      await asApp(tx)
      expect((await rowsOf(tx, sql`SELECT name FROM events`)).length).toBe(2)
    })
  })
})
