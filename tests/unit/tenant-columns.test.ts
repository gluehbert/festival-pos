import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import * as auth from '../../server/db/schema-auth'
import * as cash from '../../server/db/schema-cash'
import * as main from '../../server/db/schema'
import * as pricing from '../../server/db/schema-pricing'
import * as service from '../../server/db/schema-service'
import * as setup from '../../server/db/schema-setup'

// Every table with operating data names its tenant, so row-level security
// can cover it. These hold no tenant's data (or come before the tenant is
// known, like a failed login).
const WITHOUT_TENANT = new Set(['login_attempts', 'webauthn_challenges', 'maintenance_runs'])

const tables = [auth, cash, main, pricing, service, setup]
  .flatMap((m) => Object.values(m))
  .filter((v): v is PgTable => v instanceof PgTable)
  .map((t) => getTableConfig(t))

describe('tenant columns', () => {
  it('every table with operating data has a non-null tenant_id', () => {
    const missing = tables
      .filter((t) => !WITHOUT_TENANT.has(t.name))
      .filter((t) => !t.columns.some((c) => c.name === 'tenant_id' && c.notNull))
      .map((t) => t.name)
    expect(tables.length).toBeGreaterThan(20)
    expect(missing).toEqual([])
  })
})
