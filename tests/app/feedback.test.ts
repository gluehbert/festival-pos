import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { useAuthStore, type StaffRole } from '~/stores/auth'
import HeaderMenu from '~/components/common/HeaderMenu.vue'
import FeedbackDialog from '~/components/common/FeedbackDialog.vue'
import FeedbackPage from '~/pages/admin/feedback.vue'
import { deviceClass, useFeedback } from '~/composables/useFeedback'
import { useCookie } from './setup/imports'

const route = { path: '/staff/order' }
vi.mock('vue-router', () => ({ useRoute: () => route }))

const fetchMock = vi.fn()
const stubs = {
  NuxtLink: RouterLinkStub,
  UPopover: { template: '<div><slot /><slot name="content" :close="() => {}" /></div>' },
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('$fetch', fetchMock)
  useCookie<string>('csrf').value = 'x'.repeat(64)
  useFeedback().hide()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function signIn(role: StaffRole) {
  useAuthStore().staff = { staffId: 's', username: 'alice', role, theme: 'system' }
}

const sentBody = () => (fetchMock.mock.calls.find((c) => c[0] === '/api/feedback/app')?.[1] as { body: Record<string, unknown> }).body

describe('feedback on the app', () => {
  it('every signed-in role finds it in the header menu', async () => {
    for (const role of ['waiter', 'kitchen', 'cafe', 'admin'] as const) {
      signIn(role)
      const w = mount(HeaderMenu, { global: { stubs } })
      await w.get('[data-test="menu-feedback"]').trigger('click')
      expect(useFeedback().open.value).toBe(true)
      useFeedback().hide()
    }
  })

  it('guests do not see it', () => {
    useAuthStore().staff = null
    expect(mount(HeaderMenu, { global: { stubs } }).find('[data-test="menu-feedback"]').exists()).toBe(false)
  })

  it('sends kind and text with page, version and device class', async () => {
    signIn('waiter')
    fetchMock.mockResolvedValue({ ok: true })
    const w = mount(FeedbackDialog)
    useFeedback().show()
    await flushPromises()
    expect(w.get('[data-test="confirm-ok"]').attributes('disabled')).toBeDefined()
    await w.get('[data-kind="idea"]').trigger('click')
    await w.get('[data-test="feedback-message"]').setValue('  Tischnummer größer  ')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    await flushPromises()
    expect(sentBody()).toEqual({
      kind: 'idea', message: 'Tischnummer größer', path: '/staff/order', appVersion: 'abc1234',
      deviceClass: deviceClass(window.innerWidth), errorCode: null,
    })
    expect(useFeedback().open.value).toBe(false)
    expect(w.find('[data-test="feedback-thanks"]').exists()).toBe(true)
  })

  it('carries the code of an error message it was opened from', async () => {
    fetchMock.mockResolvedValue({ ok: true })
    const w = mount(FeedbackDialog)
    useFeedback().show('SERVER_ERROR')
    await flushPromises()
    expect(w.get('[data-test="feedback-error-code"]').text()).toContain('SERVER_ERROR')
    await w.get('[data-test="feedback-message"]').setValue('Kassieren ging nicht')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    await flushPromises()
    expect(sentBody()).toMatchObject({ kind: 'problem', errorCode: 'SERVER_ERROR' })
  })

  it('keeps the text and says why when sending fails', async () => {
    fetchMock.mockRejectedValue({ statusCode: 429, data: { data: { code: 'RATE_LIMITED' } } })
    const w = mount(FeedbackDialog)
    useFeedback().show()
    await flushPromises()
    await w.get('[data-test="feedback-message"]').setValue('Noch was')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toBe('feedback.tooMany')
    expect(useFeedback().open.value).toBe(true)
    expect((w.get('[data-test="feedback-message"]').element as HTMLTextAreaElement).value).toBe('Noch was')
  })

  it('tells phones, tablets and computers apart', () => {
    expect([deviceClass(390), deviceClass(800), deviceClass(1280)]).toEqual(['phone', 'tablet', 'desktop'])
  })
})

describe('admin feedback page', () => {
  const item = (id: string, doneAt: string | null) => ({
    id, kind: 'problem', message: `Nachricht ${id}`, path: '/staff', appVersion: 'abc', deviceClass: 'phone',
    errorCode: null, role: 'waiter', username: 'anna', eventName: 'Sommerfest', createdAt: '2026-07-01T18:00:00.000Z', doneAt,
  })

  it('shows open messages first and ticks one off', async () => {
    signIn('admin')
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/feedback') return { items: [item('a', null), item('b', '2026-07-02T10:00:00.000Z')] }
      return { ok: true }
    })
    const w = mount(FeedbackPage, { global: { stubs } })
    await flushPromises()
    expect(w.findAll('[data-test="feedback-item"]').map((li) => li.text())).toEqual([expect.stringContaining('Nachricht a')])
    await w.get('[data-test="feedback-done"]').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/feedback/a/done', expect.objectContaining({ method: 'POST', body: { done: true } }))
    expect(w.find('[data-test="feedback-empty"]').exists()).toBe(true)
    await w.get('[data-filter="done"]').trigger('click')
    expect(w.findAll('[data-test="feedback-item"]')).toHaveLength(2)
  })
})
