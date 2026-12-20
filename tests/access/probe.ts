// Calls every API route against the running app (PROBE_BASE_URL, default
// http://127.0.0.1:3000) with every identity that server/api-access.ts does
// NOT allow, and expects a refusal: 401/403, or 404 for preview-only routes.
// Uses the demo data from `pnpm db:seed`. Only refused calls are made, so
// nothing is written. Run: pnpm test:access
import process from 'node:process'
import { apiAccess, type Caller } from '../../server/api-access.ts'

const BASE = process.env.PROBE_BASE_URL ?? 'http://127.0.0.1:3000'
const DUMMY_ID = '00000000-0000-4000-8000-000000000000'
const STAFF = [
  ['admin', 'admin', 'admin123'],
  ['lead', 'lead1', '1111'],
  ['waiter', 'waiter1', '1111'],
  ['kitchen', 'kitchen1', '1111'],
  ['bar', 'bar1', '1111'],
  ['cafe', 'cafe1', '1111'],
] as const

// Routes that read the body before they know which check applies get bodies
// that pass validation, one per path through the handler.
const BODIES: Record<string, unknown[]> = {
  'orders/index.post.ts': [
    { tableNo: 1, items: [{ menuItemId: DUMMY_ID, quantity: 1 }] },
    { tableNo: 1, mode: 'walkin', items: [{ menuItemId: DUMMY_ID, quantity: 1 }] },
  ],
}

type Identity = { name: string, caller: Caller | 'none', cookies: Map<string, string> }

function keep(jar: Map<string, string>, res: Response): void {
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(';')
    const i = pair!.indexOf('=')
    jar.set(pair!.slice(0, i), pair!.slice(i + 1))
  }
}

async function call(jar: Map<string, string>, method: string, path: string, body?: unknown): Promise<Response> {
  const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
  const res = await fetch(BASE + path, {
    method,
    redirect: 'manual',
    headers: {
      'content-type': 'application/json',
      'x-csrf-token': jar.get('csrf') ?? '',
      ...(cookie ? { cookie } : {}),
    },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  })
  keep(jar, res)
  return res
}

// A valid CSRF token for everyone, so a refusal comes from the access
// check and not from the missing token.
async function identity(name: string, caller: Identity['caller'], signIn?: (jar: Map<string, string>) => Promise<Response>): Promise<Identity> {
  const jar = new Map<string, string>()
  await call(jar, 'GET', '/api/csrf-token')
  if (signIn) {
    const res = await signIn(jar)
    if (!res.ok) throw new Error(`probe: sign-in as ${name} failed with ${res.status}: ${await res.text()}`)
  }
  return { name, caller, cookies: jar }
}

// 'admin/events/[id]/tables.put.ts' → PUT /api/admin/events/<id>/tables
function request(file: string): { method: string, path: string } {
  const m = /^(.*)\.(get|post|put|patch|delete)\.ts$/.exec(file)
  if (!m) throw new Error(`probe: cannot read method from ${file}`)
  const path = m[1]!
    .replace(/(^|\/)index$/, '')
    .replace(/\[kind\]/g, 'logo')
    .replace(/\[[^\]]+\]/g, DUMMY_ID)
  return { method: m[2]!.toUpperCase(), path: `/api/${path}`.replace(/\/$/, '') }
}

function allowed(listed: readonly Caller[], who: Identity): boolean {
  if (who.caller === 'none') return false
  if (listed.includes(who.caller)) return true
  return listed.includes('staff') && who.caller !== 'guest'
}

const identities: Identity[] = [
  await identity('anonymous', 'none'),
  await identity('guest', 'guest', (jar) => call(jar, 'POST', '/api/session', { tableNo: 1, pin: 'DEMO1234' })),
]
for (const [role, username, secret] of STAFF) {
  identities.push(await identity(role, role, (jar) => call(jar, 'POST', '/api/auth/login', { username, secret })))
}

const failures: string[] = []
let checked = 0
for (const [file, listed] of Object.entries(apiAccess)) {
  if (listed.includes('anyone')) continue
  const { method, path } = request(file)
  const expected = listed.includes('preview-only') ? [404] : [401, 403]
  for (const who of identities) {
    if (allowed(listed, who)) continue
    for (const body of BODIES[file] ?? [{}]) {
      const res = await call(new Map(who.cookies), method, path, body)
      checked++
      if (!expected.includes(res.status)) {
        failures.push(`${method} ${path} as ${who.name}: got ${res.status}, expected ${expected.join('/')} (${file})`)
      }
    }
  }
}

console.log(`probe: ${checked} refused calls checked across ${Object.keys(apiAccess).length} routes`)
if (failures.length) {
  console.error(`probe: ${failures.length} calls were not refused:\n  ${failures.join('\n  ')}`)
  process.exit(1)
}
