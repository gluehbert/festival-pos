import type { tenants } from '../db/schema-tenant'
import { TenantDtoSchema, type TenantDto } from './contracts/tenant'

export function toTenantDto(row: typeof tenants.$inferSelect): TenantDto {
  return TenantDtoSchema.parse({
    id: row.id,
    slug: row.slug,
    name: row.name,
    kind: row.kind,
    status: row.status,
    createdAt: new Date(row.createdAt).toISOString(),
  })
}
