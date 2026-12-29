import { defineEventHandler, getQuery, getRouterParam, setResponseHeader } from 'h3'
import { getDb } from '../../../../db/client'
import { AppError, sendAppError } from '../../../../lib/errors'
import { requireRole } from '../../../../lib/rbac'
import { loadEventDto } from '../../../../lib/events'
import { guestFeedbackCsv, loadGuestFeedbackReport } from '../../../../lib/guest-feedback'
import { GuestFeedbackReportSchema } from '../../../../lib/contracts/feedback'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// The guests' ratings of one event for the reports page; ?format=csv for the spreadsheet.
export default defineEventHandler(async (event) => {
  try {
    requireRole(event, ['admin'])
    const id = getRouterParam(event, 'id') ?? ''
    if (!UUID.test(id)) throw new AppError('VALIDATION', 400, 'Invalid event id')
    const db = getDb()
    await loadEventDto(db, id) // 404 for unknown events
    if (getQuery(event).format === 'csv') {
      setResponseHeader(event, 'Content-Type', 'text/csv; charset=utf-8')
      setResponseHeader(event, 'Content-Disposition', `attachment; filename="guest-feedback-${new Date().toISOString().slice(0, 10)}.csv"`)
      return await guestFeedbackCsv(db, id)
    }
    return GuestFeedbackReportSchema.parse(await loadGuestFeedbackReport(db, id))
  }
  catch (err) {
    sendAppError(event, err)
  }
})
