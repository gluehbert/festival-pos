import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import GuestFeedbackCard from '~/components/guest/GuestFeedbackCard.vue'
import GuestFeedbackReport from '~/components/admin/reports/GuestFeedbackReport.vue'
import { useCookie } from './setup/imports'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('$fetch', fetchMock)
  useCookie<string>('csrf').value = 'x'.repeat(64)
  localStorage.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const puts = () => fetchMock.mock.calls.filter((c) => c[0] === '/api/feedback/guest').map((c) => (c[1] as { method: string; body: unknown }))

describe('GuestFeedbackCard', () => {
  it('saves a face with one tap, then takes an optional sentence', async () => {
    fetchMock.mockImplementation(async (_url: string, opts: { body: { rating: number; comment?: string } }) => ({ rating: opts.body.rating, comment: opts.body.comment ?? null }))
    const w = mount(GuestFeedbackCard, { props: { sessionId: 's1' } })
    await flushPromises()
    expect(w.text()).toContain('guest.feedback.ask')
    await w.get('[data-rating="3"]').trigger('click')
    await flushPromises()
    expect(puts()).toEqual([expect.objectContaining({ method: 'PUT', body: { rating: 3 } })])
    expect(w.get('[data-rating="3"]').attributes('aria-pressed')).toBe('true')
    expect(w.text()).toContain('guest.feedback.thanks')

    await w.get('[data-test="guest-feedback-comment"]').setValue(' Tolles Fest ')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(puts()[1]!.body).toEqual({ rating: 3, comment: 'Tolles Fest' })
    expect(w.find('[data-test="guest-feedback-comment-sent"]').exists()).toBe(true)

    // The same session on this phone shows the face it gave after a reload.
    const again = mount(GuestFeedbackCard, { props: { sessionId: 's1' } })
    await flushPromises()
    expect(again.get('[data-rating="3"]').attributes('aria-pressed')).toBe('true')
  })

  it('"not now" closes it for this session only', async () => {
    const w = mount(GuestFeedbackCard, { props: { sessionId: 's1' } })
    await flushPromises()
    await w.get('[data-test="guest-feedback-close"]').trigger('click')
    expect(w.find('[data-test="guest-feedback"]').exists()).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
    const reloaded = mount(GuestFeedbackCard, { props: { sessionId: 's1' } })
    await flushPromises()
    expect(reloaded.find('[data-test="guest-feedback"]').exists()).toBe(false)
    const nextSession = mount(GuestFeedbackCard, { props: { sessionId: 's2' } })
    await flushPromises()
    expect(nextSession.find('[data-test="guest-feedback"]').exists()).toBe(true)
  })

  it('says so when sending fails and stays unanswered', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const w = mount(GuestFeedbackCard, { props: { sessionId: 's1' } })
    await flushPromises()
    await w.get('[data-rating="1"]').trigger('click')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toBe('guest.feedback.failed')
    expect(w.get('[data-rating="1"]').attributes('aria-pressed')).toBe('false')
  })
})

describe('GuestFeedbackReport', () => {
  it('shows hours, the total and the sentences', async () => {
    fetchMock.mockResolvedValue({
      total: { bad: 1, okay: 0, good: 2 },
      perHour: [{ hour: '2026-07-04T18:00', bad: 0, okay: 0, good: 2 }, { hour: '2026-07-04T19:00', bad: 1, okay: 0, good: 0 }],
      comments: [{ createdAt: '2026-07-04T17:20:00.000Z', tableNo: 3, rating: 1, comment: 'Lange gewartet' }],
    })
    const w = mount(GuestFeedbackReport, { props: { eventId: 'e1' } })
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/events/e1/guest-feedback', expect.anything())
    expect(w.findAll('tbody tr')).toHaveLength(3)
    expect(w.get('[data-test="guest-feedback-total"]').text()).toMatch(/1\s*0\s*2/)
    expect(w.get('[data-test="guest-feedback-comments"]').text()).toContain('Lange gewartet')
    expect(w.get('a[download]').attributes('href')).toBe('/api/admin/events/e1/guest-feedback?format=csv')
  })

  it('says when there are no ratings yet', async () => {
    fetchMock.mockResolvedValue({ total: { bad: 0, okay: 0, good: 0 }, perHour: [], comments: [] })
    const w = mount(GuestFeedbackReport, { props: { eventId: 'e1' } })
    await flushPromises()
    expect(w.text()).toContain('admin.reports.guestFeedback.empty')
  })
})
