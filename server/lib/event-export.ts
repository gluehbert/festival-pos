import { eq, inArray } from 'drizzle-orm'
import type { Db } from '../db/client'
import { events, menuItems, orderItems, orders, paymentItems, payments, staff } from '../db/schema'
import { cashSessions, depositReturns, refunds } from '../db/schema-cash'
import { priceRules } from '../db/schema-pricing'
import { inTenant } from './tenant'

// Everything an event booked, as stored, for the tenant to keep or take
// elsewhere: event, menu, prices, orders, payments, refunds, cash drawers
// and deposit returns, plus the names behind staff ids. Login secrets,
// passkeys and guest sessions stay out. One repeatable-read transaction, so
// the parts fit together even while the event is live.
export async function exportEvent(db: Db, eventId: string, tenantId: string) {
  return await inTenant(db, tenantId, async (tx) => {
    const [event] = await tx.select().from(events).where(eq(events.id, eventId))
    const orderRows = await tx.select().from(orders).where(eq(orders.eventId, eventId))
    const orderIds = orderRows.map((o) => o.id)
    const paymentRows = await tx.select().from(payments).where(eq(payments.eventId, eventId))
    const paymentIds = paymentRows.map((p) => p.id)
    const staffRows = await tx.select({ id: staff.id, username: staff.username, role: staff.role, eventId: staff.eventId })
      .from(staff)
      .where(eq(staff.tenantId, tenantId))
    return {
      format: 'festival-pos-event-export',
      version: 1,
      exportedAt: new Date().toISOString(),
      event,
      staff: staffRows,
      menuItems: await tx.select().from(menuItems).where(eq(menuItems.eventId, eventId)),
      priceRules: await tx.select().from(priceRules).where(eq(priceRules.eventId, eventId)),
      orders: orderRows,
      orderItems: orderIds.length ? await tx.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)) : [],
      payments: paymentRows,
      paymentItems: paymentIds.length ? await tx.select().from(paymentItems).where(inArray(paymentItems.paymentId, paymentIds)) : [],
      refunds: await tx.select().from(refunds).where(eq(refunds.eventId, eventId)),
      cashSessions: await tx.select().from(cashSessions).where(eq(cashSessions.eventId, eventId)),
      depositReturns: await tx.select().from(depositReturns).where(eq(depositReturns.eventId, eventId)),
    }
  }, { isolationLevel: 'repeatable read' })
}
