import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import LiveNow from '~/components/admin/event/LiveNow.vue'
import OverviewTab from '~/pages/admin/events/[id]/index.vue'
import { useCookie } from './setup/imports'

const fetchMock = vi.fn()
const stubs = { NuxtLink: RouterLinkStub, SetupChecklist: { template: '<div data-test="setup-checklist" />' }, EventTrialPanel: true, EventEndPanel: true, EventDeletePanel: true }
const ID = '00000000-0000-4000-8000-000000000001'
const NOW = { takenCents: 123_450, openTables: { count: 3, totalCents: 4_200 }, undeliveredItems: 2, waitingHelpers: 1 }

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('$fetch', fetchMock)
  useCookie<string>('csrf').value = 'c'.repeat(64)
  fetchMock.mockResolvedValue(NOW)
})
afterEach(() => vi.unstubAllGlobals())

describe('"Right now" for the admin', () => {
  it('shows what was collected, what is open, what waits and who waits, each leading where to act', async () => {
    const w = mount(LiveNow, { props: { eventId: ID }, global: { stubs } })
    await flushPromises()
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/admin/events/${ID}/live`)
    const tile = (k: string) => w.get(`[data-test="live-${k}"]`)
    expect(tile('taken').text()).toContain('1,234.50')
    expect(tile('openTables').text()).toMatch(/3 · €42\.00/)
    expect(tile('undelivered').text()).toContain('2')
    expect(tile('waiting').classes()).toContain('bg-amber-50')
    expect(w.findAllComponents(RouterLinkStub).map((l) => l.props('to'))).toEqual([
      `/admin/events/${ID}/reports`, '/staff', '/staff', `/admin/events/${ID}/staff`,
    ])
  })

  it('takes the place of the open setup list only while the event is live for real', async () => {
    const ev = (over: object) => ({ id: ID, isActive: true, trialMode: false, trialOrders: 0, ...over })
    const live = mount(OverviewTab, { props: { event: ev({}) }, global: { stubs } })
    await flushPromises()
    expect(live.find('[data-test="live-now"]').exists()).toBe(true)
    expect(live.get('[data-test="setup-folded"]').element.tagName).toBe('DETAILS')

    for (const over of [{ trialMode: true }, { isActive: false }]) {
      const w = mount(OverviewTab, { props: { event: ev(over) }, global: { stubs } })
      await flushPromises()
      expect(w.find('[data-test="live-now"]').exists()).toBe(false)
      expect(w.find('[data-test="setup-folded"]').exists()).toBe(false)
      expect(w.find('[data-test="setup-checklist"]').exists()).toBe(true)
    }
  })
})
