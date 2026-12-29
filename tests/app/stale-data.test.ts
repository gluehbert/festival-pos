import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { useProductionStore } from '~/stores/production'
import { useTicketsStore } from '~/stores/tickets'
import { usePolling } from '~/composables/usePolling'
import { createIncreaseTracker, createLaneFillTracker, createSeenTracker } from '~/utils/arrivals'
import StaleBanner from '~/components/common/StaleBanner.vue'
import { syncErrorKind } from '~/utils/sync-error'
import { apiFailure } from './setup/api-error'
import { useFeedback } from '~/composables/useFeedback'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('$fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('polling stores report failed syncs', () => {
  it('production: throws, flags the queue as outdated and keeps the last data', async () => {
    const s = useProductionStore()
    fetchMock.mockResolvedValueOnce({ station: 'kitchen', lanes: [], items: [{ orderItemId: 'a' }] })
    await s.fetchQueue()
    expect(s.syncFailed).toBe(false)
    const at = s.lastSyncAt
    expect(at).toEqual(expect.any(Number))

    fetchMock.mockRejectedValueOnce(new Error('timeout'))
    await expect(s.fetchQueue()).rejects.toThrow('timeout')
    expect(s.syncFailed).toBe(true)
    expect(s.lastSyncAt).toBe(at)
    expect(s.queue).toHaveLength(1)

    fetchMock.mockResolvedValueOnce({ station: 'kitchen', lanes: [], items: [] })
    await s.fetchQueue()
    expect(s.syncFailed).toBe(false)
  })

  it('tickets: the list throws; a failed reload of the detail keeps the ticket', async () => {
    const s = useTicketsStore()
    fetchMock.mockRejectedValueOnce(new Error('down'))
    await expect(s.refresh()).rejects.toThrow('down')
    expect(s.syncFailed).toBe(true)
    expect(s.lastSyncAt).toBeNull()

    fetchMock.mockResolvedValueOnce({ ticketKey: 't-3', items: [] })
    await s.load('t-3')
    expect(s.syncFailed).toBe(false)
    expect(s.lastSyncAt).toEqual(expect.any(Number))

    fetchMock.mockRejectedValueOnce(new Error('down'))
    await expect(s.load('t-3')).resolves.toBeNull()
    expect(s.syncFailed).toBe(true)
    expect(s.selected?.ticketKey).toBe('t-3')

    // Another ticket must not show the old one.
    fetchMock.mockRejectedValueOnce(new Error('down'))
    await s.load('t-4')
    expect(s.selected).toBeNull()
  })

  it('lets the poller back off while the queue cannot be loaded', async () => {
    vi.useFakeTimers()
    const s = useProductionStore()
    fetchMock.mockRejectedValue(new Error('down'))
    const p = usePolling(() => s.fetchQueue(), { intervalMs: 1000, maxBackoffMs: 4000 })
    p.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // 2 s, then 4 s (capped) instead of every second.
    await vi.advanceTimersByTimeAsync(1999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(4000)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    p.stop()
  })

  it('retries at once when the device comes back online', async () => {
    vi.useFakeTimers()
    const fn = vi.fn().mockResolvedValue(1)
    const w = mount({ setup: () => void usePolling(fn, { intervalMs: 60_000 }), render: () => null })
    await vi.advanceTimersByTimeAsync(0)
    expect(fn).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(fn).toHaveBeenCalledTimes(2)
    w.unmount()
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(fn).toHaveBeenCalledTimes(2)
  })
})

describe('StaleBanner', () => {
  it('is hidden while polls succeed', () => {
    const w = mount(StaleBanner, { props: { failed: false, since: Date.now() } })
    expect(w.find('[data-test="stale-banner"]').exists()).toBe(false)
  })

  it('names the time of the last good data and offers a retry', async () => {
    const since = new Date(2026, 5, 13, 18, 42, 7).getTime()
    const w = mount(StaleBanner, { props: { failed: true, since } })
    expect(w.attributes('role')).toBe('alert')
    expect(w.text()).toContain('common.stale.since')
    expect(w.text()).toContain('18:42:07')
    await w.find('button').trigger('click')
    expect(w.emitted('retry')).toHaveLength(1)
  })

  it('says so when nothing was loaded yet', () => {
    const w = mount(StaleBanner, { props: { failed: true, since: null } })
    expect(w.text()).toContain('common.stale.never')
  })

  it('names a server-side failure instead of "no connection"', () => {
    const since = new Date(2026, 5, 13, 18, 42, 7).getTime()
    const w = mount(StaleBanner, { props: { failed: true, since, error: apiFailure(500, 'SCHEMA_MISMATCH') } })
    expect(w.text()).toContain('common.stale.schema')
    expect(w.text()).toContain('common.stale.lastSync')
    expect(w.text()).not.toContain('common.stale.since')
  })

  it('offers to report a server or version error, with its code', async () => {
    const w = mount(StaleBanner, { props: { failed: true, since: null, error: apiFailure(500, 'SCHEMA_MISMATCH') } })
    await w.get('[data-test="stale-report"]').trigger('click')
    expect(useFeedback().open.value).toBe(true)
    expect(useFeedback().errorCode.value).toBe('SCHEMA_MISMATCH')
    useFeedback().hide()
    // A gateway error carries no app payload: the status stands in.
    const gateway = Object.assign(new Error('bad gateway'), { statusCode: 502, status: 502 })
    await mount(StaleBanner, { props: { failed: true, since: null, error: gateway } }).get('[data-test="stale-report"]').trigger('click')
    expect(useFeedback().errorCode.value).toBe('HTTP_502')
    useFeedback().hide()
  })

  it('offers no report without a connection or without an event', () => {
    expect(mount(StaleBanner, { props: { failed: true, since: null } }).find('[data-test="stale-report"]').exists()).toBe(false)
    const noEvent = mount(StaleBanner, { props: { failed: true, since: null, error: apiFailure(404, 'NOT_FOUND') } })
    expect(noEvent.find('[data-test="stale-report"]').exists()).toBe(false)
  })
})

describe('syncErrorKind', () => {
  it('tells network, missing event, schema and server failures apart', () => {
    expect(syncErrorKind(new TypeError('Failed to fetch'))).toBe('offline')
    expect(syncErrorKind(null)).toBe('offline')
    expect(syncErrorKind(apiFailure(404, 'NOT_FOUND'))).toBe('noEvent')
    expect(syncErrorKind(apiFailure(500, 'SCHEMA_MISMATCH'))).toBe('schema')
    expect(syncErrorKind(apiFailure(500, 'INTERNAL'))).toBe('server')
    expect(syncErrorKind({ statusCode: 502, data: '<html>Bad Gateway</html>' })).toBe('server')
  })

  it('stores keep the failure of the last poll', async () => {
    const s = useTicketsStore()
    const failure = apiFailure(500, 'SCHEMA_MISMATCH')
    fetchMock.mockRejectedValueOnce(failure)
    await expect(s.refresh()).rejects.toBe(failure)
    expect(s.syncError).toBe(failure)
  })
})

describe('arrival trackers', () => {
  it('seen tracker: quiet on the first load, reports new IDs once', () => {
    const t = createSeenTracker()
    expect(t.update(['a', 'b'])).toEqual([])
    expect(t.update(['a', 'b', 'c'])).toEqual(['c'])
    expect(t.update(['c'])).toEqual([])
    // Back after a rollback: no news.
    expect(t.update(['a', 'c'])).toEqual([])
    t.reset()
    expect(t.update(['x'])).toEqual([])
  })

  it('lane fill tracker: only a lane that was empty and got a card', () => {
    const t = createLaneFillTracker()
    expect(t.update([{ lane: 1, groupKey: null }, { lane: 2, groupKey: 'a' }])).toEqual([])
    // Lane 1 gets work; lane 2 is refilled right after "Done": quiet.
    expect(t.update([{ lane: 1, groupKey: 'b' }, { lane: 2, groupKey: 'c' }])).toEqual([1])
    expect(t.update([{ lane: 1, groupKey: 'b' }, { lane: 2, groupKey: null }])).toEqual([])
    // A lane added with +: its person is looking already.
    expect(t.update([{ lane: 1, groupKey: 'b' }, { lane: 2, groupKey: 'd' }, { lane: 3, groupKey: 'e' }])).toEqual([2])
    t.reset()
    expect(t.update([{ lane: 1, groupKey: null }])).toEqual([])
  })

  it('increase tracker: reports keys whose count grew', () => {
    const t = createIncreaseTracker()
    expect(t.update(new Map([['t-1', 2]]))).toEqual([])
    expect(t.update(new Map([['t-1', 2], ['t-2', 0]]))).toEqual([])
    expect(t.update(new Map([['t-1', 3], ['t-2', 1], ['t-5', 1]]))).toEqual(['t-1', 't-2', 't-5'])
    // Served (back to 0), then ready again: news.
    expect(t.update(new Map([['t-1', 0]]))).toEqual([])
    expect(t.update(new Map([['t-1', 1]]))).toEqual(['t-1'])
    t.reset()
    expect(t.update(new Map([['t-1', 9]]))).toEqual([])
  })
})

describe('background polls do not flash the loading text', () => {
  it('production: only the first load counts as loading', async () => {
    const s = useProductionStore()
    let answer!: (v: unknown) => void
    fetchMock.mockReturnValueOnce(new Promise((r) => { answer = r }))
    const first = s.fetchQueue()
    expect(s.firstLoad).toBe(true)
    answer({ station: 'kitchen', lanes: [], items: [] })
    await first
    expect(s.firstLoad).toBe(false)

    fetchMock.mockReturnValueOnce(new Promise((r) => { answer = r }))
    const poll = s.fetchQueue()
    expect(s.loading).toBe(true)
    expect(s.firstLoad).toBe(false)
    answer({ station: 'kitchen', lanes: [], items: [] })
    await poll
  })

  it('tickets: the list counts as loaded after its first answer', async () => {
    const s = useTicketsStore()
    expect(s.listLoaded).toBe(false)
    fetchMock.mockResolvedValueOnce({ tickets: [], serverNow: new Date().toISOString() })
    await s.refresh()
    expect(s.listLoaded).toBe(true)
  })
})
