import { defineEventHandler, getRequestURL, setResponseHeader, setResponseStatus } from 'h3'
import { getDb } from '../../db/client'
import { AppError, sendAppError } from '../../lib/errors'
import { activeTenant } from '../../lib/tenant'
import { rememberTenant } from '../../lib/tenant-links'

// /b/<slug>/<path>: the device remembers the tenant, then opens /<path> with
// the same query (table key, join code). Printed QR codes and join links use
// this form, so the app's own pages need no slug in their paths.
export default defineEventHandler(async (event) => {
  try {
    const url = getRequestURL(event)
    const [, , slug, ...rest] = url.pathname.split('/')
    const tenant = await activeTenant(getDb(), slug)
    if (!tenant) throw new AppError('NOT_FOUND', 404, 'Unknown tenant')
    rememberTenant(event, tenant.slug)
    // Empty segments dropped: "/b/x//evil.example" must not become "//evil.example".
    const path = `/${rest.filter((s) => s !== '').join('/')}`
    setResponseHeader(event, 'location', `${path}${url.search}`)
    setResponseStatus(event, 302)
    return ''
  }
  catch (err) {
    sendAppError(event, err)
  }
})
