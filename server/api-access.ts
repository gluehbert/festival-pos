import type { StaffRole } from './lib/auth'

// Who may call each API route (file under server/api/). Every route must be
// listed: tests/unit/api-access.test.ts fails when a route is missing or its
// role checks differ from this list, and tests/access/probe.ts calls every
// route against the running app with every identity that is NOT listed and
// expects 401/403 (404 for preview-only).
//
// A change here widens or narrows who can do what: review it on purpose.
//
//   anyone        no sign-in at all (login, guest landing, public assets)
//   guest         a guest session at a table (event PIN or QR code)
//   staff         any signed-in staff member, whatever the role
//   cron-secret   Vercel Cron with `Authorization: Bearer $CRON_SECRET`
//   preview-only  only on Vercel preview deployments, 404 everywhere else
//   platform      an admin listed in PLATFORM_ADMIN_IDS (runs the tenants)
//   <role>        a staff member with exactly that role
export type Caller = 'anyone' | 'guest' | 'staff' | 'cron-secret' | 'preview-only' | 'platform' | StaffRole

const ADMIN = ['admin'] as const
const SERVICE = ['waiter', 'lead', 'admin'] as const
const LEADS = ['lead', 'admin'] as const
const STATIONS = ['kitchen', 'bar', 'cafe', 'admin'] as const
const CALLS = ['waiter', 'lead', 'admin', 'bar'] as const

export const apiAccess: Record<string, readonly Caller[]> = {
  // Platform: tenants, nothing of their data
  'platform/tenants/[id].patch.ts': ['platform'],
  'platform/tenants/index.get.ts': ['platform'],
  'platform/tenants/index.post.ts': ['platform'],

  // Admin: event setup, menu, staff, reports
  'admin/events/[id].delete.ts': ADMIN,
  'admin/events/[id]/activate.post.ts': ADMIN,
  'admin/events/[id]/allergens.get.ts': ADMIN,
  'admin/events/[id]/assets/[kind].delete.ts': ADMIN,
  'admin/events/[id]/assets/[kind].put.ts': ADMIN,
  'admin/events/[id]/branding.get.ts': ADMIN,
  'admin/events/[id]/branding.patch.ts': ADMIN,
  'admin/events/[id]/buzzers.get.ts': ADMIN,
  'admin/events/[id]/buzzers.put.ts': ADMIN,
  'admin/events/[id]/cheat-sheet.get.ts': ADMIN,
  'admin/events/[id]/end-check.get.ts': ADMIN,
  'admin/events/[id]/end.post.ts': ADMIN,
  'admin/events/[id]/export.get.ts': ADMIN,
  'admin/events/[id]/join-code.post.ts': ADMIN,
  'admin/events/[id]/join-requests/[requestId].post.ts': ADMIN,
  'admin/events/[id]/join.get.ts': ADMIN,
  'admin/events/[id]/legal.get.ts': ADMIN,
  'admin/events/[id]/live.get.ts': ADMIN,
  'admin/events/[id]/menu-items/import.post.ts': ADMIN,
  'admin/events/[id]/menu-items/index.get.ts': ADMIN,
  'admin/events/[id]/menu-items/index.post.ts': ADMIN,
  'admin/events/[id]/menu-items/template.get.ts': ADMIN,
  'admin/events/[id]/price-rules/index.get.ts': ADMIN,
  'admin/events/[id]/price-rules/index.post.ts': ADMIN,
  'admin/events/[id]/qr-codes.get.ts': ADMIN,
  'admin/events/[id]/reports.get.ts': ADMIN,
  'admin/events/[id]/reports/all.get.ts': ADMIN,
  'admin/events/[id]/setup.get.ts': ADMIN,
  'admin/events/[id]/setup.post.ts': ADMIN,
  'admin/events/[id]/tables.put.ts': ADMIN,
  'admin/events/[id]/trial-data.delete.ts': ADMIN,
  'admin/events/[id]/trial.put.ts': ADMIN,
  'admin/events/index.get.ts': ADMIN,
  'admin/events/index.post.ts': ADMIN,
  'admin/menu-items/[id].patch.ts': ADMIN,
  'admin/order-items/[id]/refund.post.ts': LEADS,
  'admin/price-rules/[id].delete.ts': ADMIN,
  'admin/price-rules/[id].patch.ts': ADMIN,
  'admin/staff/[id].patch.ts': ADMIN,
  'admin/staff/[id]/passkeys/[passkeyId].delete.ts': ADMIN,
  'admin/staff/[id]/passkeys/index.get.ts': ADMIN,
  'admin/staff/index.get.ts': ADMIN,
  'admin/staff/index.post.ts': ADMIN,

  // Sign-in and the own account
  'auth/login.post.ts': ['anyone'],
  'auth/logout.post.ts': ['anyone'],
  'auth/me.get.ts': ['staff'],
  'auth/passkeys/[id].delete.ts': ['staff'],
  'auth/passkeys/index.get.ts': ['staff'],
  'auth/passkeys/login-options.post.ts': ['anyone'],
  'auth/passkeys/login.post.ts': ['anyone'],
  'auth/passkeys/register-options.post.ts': ['staff'],
  'auth/passkeys/register.post.ts': ['staff'],
  'auth/password.post.ts': ADMIN,
  'auth/theme.put.ts': ['staff'],
  'csrf-token.get.ts': ['anyone'],
  'preview/login.post.ts': ['preview-only'],
  // Helpers who join by link: the request carries its own one-time token.
  'join/index.post.ts': ['anyone'],
  'join/status.get.ts': ['anyone'],

  // Service: tickets, payments, cash drawer
  'cash/session.get.ts': SERVICE,
  'cash/session.post.ts': SERVICE,
  'cash/session/close.post.ts': SERVICE,
  'deposit-returns/index.post.ts': SERVICE,
  'deposit-returns/options.get.ts': SERVICE,
  'order-items/[id]/void.post.ts': SERVICE,
  'payments/[id]/release.post.ts': SERVICE,
  'payments/index.post.ts': SERVICE,
  'tickets/[id].get.ts': SERVICE,
  'tickets/[id]/assign.delete.ts': SERVICE,
  'tickets/[id]/assign.post.ts': SERVICE,
  'tickets/[id]/checked.post.ts': SERVICE,
  'tickets/[id]/served.post.ts': SERVICE,
  'tickets/guest-sessions/end.post.ts': LEADS,
  // Shift lead lets helpers in from the service screen
  'tickets/join-requests/[requestId].post.ts': LEADS,
  'tickets/join-requests/index.get.ts': LEADS,
  'tickets/index.get.ts': SERVICE,
  'tickets/team.get.ts': LEADS,
  'waiter-calls/[id]/ack.post.ts': CALLS,
  'waiter-calls/index.get.ts': CALLS,

  // Production stations
  'menu/[id]/availability.patch.ts': STATIONS,
  'production/cafe.patch.ts': ['cafe', 'admin'],
  'production/items/[id].patch.ts': STATIONS,
  'production/lanes.patch.ts': STATIONS,
  'production/menu.get.ts': STATIONS,
  'production/orders/[id]/done.post.ts': STATIONS,
  'production/queue.get.ts': STATIONS,

  // Guests at the table (orders also come from the service)
  'orders/index.post.ts': ['guest', ...SERVICE],
  'orders/session.get.ts': ['guest'],
  'session/me.get.ts': ['guest'],
  'waiter-calls/index.post.ts': ['guest'],
  'waiter-calls/table.get.ts': ['guest'],

  // Public: guest landing, menu and event look before the PIN
  'event/branding.get.ts': ['anyone'],
  'event/legal.get.ts': ['anyone'],
  'events/[id]/assets/[kind].get.ts': ['anyone'],
  'healthz.get.ts': ['anyone'],
  // Browser error reports before sign-in too; foreign origins refused.
  'monitoring/sentry.post.ts': ['anyone'],
  'menu/index.get.ts': ['anyone'],
  // Best sellers for everyone; a guest or waiter also gets the table's own.
  'menu/popular.get.ts': ['anyone'],
  'session.post.ts': ['anyone'],

  // Background jobs
  'cron/sweep.get.ts': ['cron-secret'],
}
