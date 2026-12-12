import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import JoinWaiting from '~/components/staff/JoinWaiting.vue'
import { useCookie } from './setup/imports'
import { apiFailure } from './setup/api-error'

const fetchMock = vi.fn()
const LISA = { id: '00000000-0000-4000-8000-0000000000a1', name: 'Lisa', rejoin: false, role: null, createdAt: '2026-12-12T10:00:00.000Z' }
const TOM = { ...LISA, id: '00000000-0000-4000-8000-0000000000a2', name: 'Tom', rejoin: true }

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('$fetch', fetchMock)
  useCookie<string>('csrf').value = 'c'.repeat(64)
})
afterEach(() => vi.unstubAllGlobals())

describe('helpers waiting at the join link (service screen)', () => {
  it('shows nothing while nobody waits', async () => {
    fetchMock.mockResolvedValue({ pending: [] })
    const w = mount(JoinWaiting)
    await flushPromises()
    expect(w.find('[data-test="join-waiting"]').exists()).toBe(false)
  })

  it('lets a helper in with one tap on a role and turns another away', async () => {
    fetchMock.mockResolvedValueOnce({ pending: [LISA, TOM] })
    const w = mount(JoinWaiting)
    await flushPromises()
    const people = w.findAll('[data-test="join-waiting-person"]')
    expect(people.map((p) => p.text())).toEqual([expect.stringContaining('Lisa'), expect.stringContaining('Tom')])
    expect(people[1]!.text()).toContain('admin.join.rejoin')
    // No "shift lead" button: that stays with the admin.
    expect(people[0]!.findAll('button').map((b) => b.attributes('data-test'))).toEqual(
      ['join-waiting-reject', 'join-as-waiter', 'join-as-kitchen', 'join-as-bar', 'join-as-cafe'],
    )

    fetchMock.mockResolvedValue({ ok: true })
    await people[0]!.get('[data-test="join-as-bar"]').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(`/api/tickets/join-requests/${LISA.id}`, expect.objectContaining({ method: 'POST', body: { decision: 'approve', role: 'bar' } }))
    await w.get('[data-test="join-waiting-reject"]').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(`/api/tickets/join-requests/${TOM.id}`, expect.objectContaining({ body: { decision: 'reject', role: 'waiter' } }))
    expect(w.find('[data-test="join-waiting"]').exists()).toBe(false)
  })

  it('says so when the server refuses (decided meanwhile, or the admin\'s to decide)', async () => {
    fetchMock.mockResolvedValueOnce({ pending: [TOM] })
    const w = mount(JoinWaiting)
    await flushPromises()
    fetchMock.mockRejectedValueOnce(apiFailure(403, 'FORBIDDEN', { message: 'Only an admin lets this account in again' }))
    fetchMock.mockResolvedValue({ pending: [TOM] })
    await w.get('[data-test="join-as-waiter"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="join-waiting-failed"]').text()).toContain('staff.joinWaiting.failed')
  })
})
