import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

// Writes run in inTenant() (server/lib/tenant.ts), which sets the tenant for
// row level security. A bare db.transaction() runs without it, so the
// database would not catch a write into another tenant. Only code that
// works across tenants on purpose may open one.
const SERVER_DIR = join(process.cwd(), 'server')
const ALLOWED = new Set([
  'lib/tenant.ts',
  'api/platform/tenants/index.post.ts', // creates the tenant, logs in the platform admin's
  'api/platform/tenants/[id].patch.ts', // the tenants table has no tenant
])

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name)
    if (e.isDirectory()) return e.name === 'db' ? [] : sourceFiles(full)
    return e.name.endsWith('.ts') ? [relative(SERVER_DIR, full).split(sep).join('/')] : []
  })
}

describe('tenant transactions', () => {
  it('opens transactions through inTenant only', () => {
    const offenders = sourceFiles(SERVER_DIR).filter((f) =>
      !ALLOWED.has(f) && /\.transaction\(/.test(readFileSync(join(SERVER_DIR, f), 'utf8')))
    expect(offenders).toEqual([])
  })
})
