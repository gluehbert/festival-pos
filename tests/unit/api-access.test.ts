import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { apiAccess, type Caller } from '../../server/api-access'
import * as rbac from '../../server/lib/rbac'

// Keeps server/api-access.ts complete and true to the code: a new route
// without an entry, or a role check that differs from the list, fails CI.
const API_DIR = join(process.cwd(), 'server', 'api')
const STAFF_ROLES = ['admin', 'lead', 'waiter', 'kitchen', 'bar', 'cafe'] as const

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name)
    if (e.isDirectory()) return routeFiles(full)
    return e.name.endsWith('.ts') ? [relative(API_DIR, full).split(sep).join('/')] : []
  })
}

// `['admin', ...STATION_ROLES]` or `SERVICE_ROLES` → role names.
function rolesOf(expr: string): string[] {
  const named = rbac as unknown as Record<string, readonly string[]>
  const trimmed = expr.trim()
  if (!trimmed.startsWith('[')) return [...(named[trimmed] ?? [`<unknown ${trimmed}>`])]
  return trimmed.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean).flatMap((item) => {
    if (item.startsWith('...')) return [...(named[item.slice(3)] ?? [`<unknown ${item}>`])]
    return [item.replace(/['"]/g, '')]
  })
}

// What the handler's source says about who may call it.
function callersInCode(source: string): Caller[] {
  const found = new Set<Caller>()
  for (const m of source.matchAll(/requireRole\(event,\s*([^)]*)\)/g)) {
    for (const r of rolesOf(m[1]!)) found.add(r as Caller)
  }
  if (/requireStaff\(event\)|context\.auth\?\.staff/.test(source)) found.add('staff')
  if (/context\.guest/.test(source)) found.add('guest')
  if (/CRON_SECRET/.test(source)) found.add('cron-secret')
  if (/requirePreviewLogin\(/.test(source)) found.add('preview-only')
  if (/requirePlatformAdmin\(event\)/.test(source)) found.add('platform')
  if (found.size === 0) found.add('anyone')
  return [...found].sort()
}

describe('API access list (server/api-access.ts)', () => {
  const files = routeFiles(API_DIR).sort()

  it('lists every route under server/api', () => {
    const missing = files.filter((f) => !(f in apiAccess))
    expect(missing, 'add these routes to server/api-access.ts').toEqual([])
  })

  it('lists no route that no longer exists', () => {
    const stale = Object.keys(apiAccess).filter((f) => !files.includes(f))
    expect(stale, 'remove these entries from server/api-access.ts').toEqual([])
  })

  it.each(files)('%s checks exactly the callers the list allows', (file) => {
    const listed = [...(apiAccess[file] ?? [])].sort()
    const source = readFileSync(join(API_DIR, file), 'utf8')
    // A public route may still read who is calling to tailor its answer,
    // but must not gate on a role.
    if (listed.includes('anyone')) {
      expect(listed).toEqual(['anyone'])
      expect(source).not.toMatch(/requireRole\(|requireStaff\(|CRON_SECRET|requirePreviewLogin\(/)
      return
    }
    expect(callersInCode(source)).toEqual(listed)
  })

  it('uses only known staff roles', () => {
    const known = new Set<string>([...STAFF_ROLES, 'anyone', 'guest', 'staff', 'cron-secret', 'preview-only', 'platform'])
    const unknown = Object.values(apiAccess).flat().filter((c) => !known.has(c))
    expect(unknown).toEqual([])
  })
})
