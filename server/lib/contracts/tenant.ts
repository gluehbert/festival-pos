import { z } from 'zod'
import { Password, Username } from './staff-admin'

// A tenant's name in links (/b/<slug>/...): lower-case letters, digits and
// inner dashes, so it reads well when printed under a QR code.
export const TenantSlugSchema = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/)

const TenantKind = z.enum(['club', 'gastro'])
const TenantStatus = z.enum(['active', 'suspended'])

// A new tenant comes with its first admin; that admin sets up everything else.
export const CreateTenantSchema = z.object({
  slug: TenantSlugSchema,
  name: z.string().trim().min(1).max(80),
  kind: TenantKind,
  adminUsername: Username,
  adminPassword: Password,
})
export type CreateTenant = z.infer<typeof CreateTenantSchema>

export const UpdateTenantSchema = z.object({ status: TenantStatus })

export const TenantDtoSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  kind: TenantKind,
  status: TenantStatus,
  createdAt: z.string(),
})
export type TenantDto = z.infer<typeof TenantDtoSchema>

export const TenantsListSchema = z.object({ tenants: z.array(TenantDtoSchema) })
