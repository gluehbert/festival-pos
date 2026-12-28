import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

// Which event is live is decided in one place, server/lib/active-event.ts.
// A route that queries events.is_active on its own would be missed when that
// lookup gets scoped (per tenant), so new ones fail here. The files listed
// below only check that an event they already found by id is still live.
const SERVER_DIR = join(process.cwd(), 'server')
const ALLOWED = new Set([
  'lib/active-event.ts',
  'lib/event-end.ts', // ends the event with the given id only while it is live
  'lib/staff-join.ts', // the join code names the event
  'api/production/orders/[id]/done.post.ts', // the order names the event
])

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name)
    if (e.isDirectory()) return e.name === 'db' ? [] : sourceFiles(full)
    return e.name.endsWith('.ts') ? [relative(SERVER_DIR, full).split(sep).join('/')] : []
  })
}

describe('active event lookups', () => {
  it('only server/lib/active-event.ts looks up the live event', () => {
    const offenders = sourceFiles(SERVER_DIR).filter((f) =>
      !ALLOWED.has(f) && /eq\(events\.isActive,\s*true\)/.test(readFileSync(join(SERVER_DIR, f), 'utf8')))
    expect(offenders).toEqual([])
  })
})
