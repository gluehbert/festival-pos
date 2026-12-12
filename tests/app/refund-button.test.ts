import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { useAuthStore } from '~/stores/auth'
import { usePaymentsStore } from '~/stores/payments'
import TablePage from '~/pages/staff/[table]/index.vue'
import VoidDialog from '~/components/staff/VoidDialog.vue'
import { useCookie } from './setup/imports'
import { apiFailure } from './setup/api-error'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { table: '5' }, path: '/staff/5' }) }))

const fetchMock = vi.fn()
const stubs = { NuxtLink: RouterLinkStub }
const NOW = '2026-10-16T18:00:00.000Z'
const ticket = {
  ticketKey: 't-5', tableNo: 5, status: 'paid', totalCents: 400, unpaidCents: 0, lockedBy: null, lockExpiresAt: null,
  lastOrderAt: NOW, lastCheckAt: null, assignee: null, serverNow: NOW,
  items: [{
    orderItemId: '00000000-0000-4000-8000-000000000001', orderId: '00000000-0000-4000-8000-0000000000aa', menuItemId: 'beer',
    nameDe: 'Bier', nameEn: 'Beer', quantity: 1, unitPriceCents: 400, depositCents: 0, note: null, station: 'bar',
    productionStatus: 'done', paymentStatus: 'paid', served: true, createdAt: NOW,
  }],
}

function mountAs(role: 'lead' | 'waiter' | 'admin') {
  useAuthStore().staff = { staffId: 's', username: 'u', role, theme: 'system' }
  return mount(TablePage, { global: { stubs } })
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('$fetch', fetchMock)
  useCookie<string>('csrf').value = 'c'.repeat(64)
  fetchMock.mockResolvedValue(ticket)
})
afterEach(() => vi.unstubAllGlobals())

describe('refund button on the table page', () => {
  it.each([['lead', true], ['admin', true], ['waiter', false]] as const)('%s: visible = %s', async (role, visible) => {
    const w = mountAs(role)
    await flushPromises()
    expect(w.text().includes('staff.refund.button')).toBe(visible)
  })
})

describe('table page actions', () => {
  it('puts "Add order" for this table first, so more orders skip the table picker', async () => {
    const w = mountAs('waiter')
    await flushPromises()
    const add = w.get('[data-test="table-add-order"]')
    expect(add.findComponent(RouterLinkStub).props('to')).toBe('/staff/order?table=5')
    expect(add.text()).toContain('staff.detail.addOrder')
  })
})

describe('table page order', () => {
  it('shows what is ready right under the two big buttons and who holds the table last', async () => {
    const item = { ...ticket.items[0]!, paymentStatus: 'unpaid', served: false }
    fetchMock.mockResolvedValue({ ...ticket, status: 'open', unpaidCents: 400, items: [item] })
    // The shift lead may void a finished item: its row shows the button.
    const w = mountAs('lead')
    await flushPromises()
    const html = w.html()
    const at = (test: string) => html.indexOf(`data-test="${test}"`)
    expect(at('ready-banner')).toBeGreaterThan(at('table-add-order'))
    expect(at('table-checked')).toBeGreaterThan(at('ready-banner'))
    expect(at('table-assignment')).toBeGreaterThan(at('table-checked'))
    expect(html).toContain('staff.void.button')
    expect(at('table-assignment')).toBeGreaterThan(html.indexOf('staff.void.button'))
  })
})

describe('refund without an open drawer', () => {
  it('keeps the server code and links to the cash page', async () => {
    fetchMock.mockRejectedValue(apiFailure(409, 'CASH_SESSION_REQUIRED', { message: 'Open your drawer first, then refund' }))
    const payments = usePaymentsStore()
    expect(await payments.refundItem('id', 'too cold')).toBe(false)
    expect(payments.errorCode).toBe('CASH_SESSION_REQUIRED')

    const w = mount(VoidDialog, {
      props: { open: true, itemName: 'x', refund: true, error: payments.error, errorCode: payments.errorCode },
      global: { stubs },
    })
    expect(w.find('[role="alert"]').text()).toContain('staff.refund.needsDrawer')
    expect(w.findComponent(RouterLinkStub).props('to')).toBe('/staff/cash')
  })
})
