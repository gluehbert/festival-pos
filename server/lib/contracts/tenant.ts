import { z } from 'zod'

// A tenant's name in links (/b/<slug>/...): lower-case letters, digits and
// inner dashes, so it reads well when printed under a QR code.
export const TenantSlugSchema = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/)
