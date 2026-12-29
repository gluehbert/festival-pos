import type { H3Event } from 'h3'
import { AppError } from './errors'
import type { StaffJwtPayload, StaffRole } from './auth'
import { DEFAULT_TENANT_ID } from '../db/schema-tenant'

export function requireRole(event: H3Event, roles: readonly StaffRole[]): StaffJwtPayload {
  const staff = event.context.auth?.staff as StaffJwtPayload | undefined
  if (!staff) {
    throw new AppError('UNAUTHORIZED', 401, 'Authentication required')
  }
  if (roles.length > 0 && !roles.includes(staff.role)) {
    throw new AppError('FORBIDDEN', 403, `Role '${staff.role}' is not permitted here`)
  }
  return staff
}

export function requireStaff(event: H3Event): StaffJwtPayload {
  return requireRole(event, [])
}

// Staff who work one production station (their role is the station).
export const STATION_ROLES = ['kitchen', 'bar', 'cafe'] as const
export const isStationRole = (role: StaffRole): role is (typeof STATION_ROLES)[number] => (STATION_ROLES as readonly StaffRole[]).includes(role)

// Everyone who takes orders and cashes up in the service area.
export const SERVICE_ROLES: readonly StaffRole[] = ['waiter', 'lead', 'admin']
// Who hands out tables to others at the start of a shift.
export const TABLE_LEAD_ROLES: readonly StaffRole[] = ['lead', 'admin']
// Who can hold tables: the people serving them (admins only via a shift lead).
export const SERVING_ROLES: readonly StaffRole[] = ['waiter', 'lead']
// Who sees and answers guests' calls for the service: the service, and the
// bar screen that every waiter walks past.
export const CALL_ROLES: readonly StaffRole[] = ['waiter', 'lead', 'admin', 'bar']

// The people who run the platform: they create and suspend tenants, and see
// nothing of a tenant's own data. Admin accounts listed by id in
// PLATFORM_ADMIN_IDS (comma-separated), so no tenant admin can grant it.
export function requirePlatformAdmin(event: H3Event): StaffJwtPayload {
  const staff = requireRole(event, ['admin'])
  // Preview deployments (behind Vercel's login): the one-tap preview admin
  // may try the platform page without setting PLATFORM_ADMIN_IDS.
  if (process.env.VERCEL_ENV === 'preview' && staff.username === 'preview-admin' && (staff.tenantId ?? DEFAULT_TENANT_ID) === DEFAULT_TENANT_ID) return staff
  const ids = (process.env.PLATFORM_ADMIN_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (!ids.includes(staff.staffId)) throw new AppError('FORBIDDEN', 403, 'Platform admins only')
  return staff
}
