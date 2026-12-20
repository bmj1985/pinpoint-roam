import { afterEach, describe, expect, test, vi } from 'vitest'

async function load() {
  vi.resetModules()
  vi.stubEnv('VITE_FIREBASE_DATABASE_URL', 'https://stats.test/')
  return import('../../src/lib/dailyCap')
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('whether the day\'s Google loads are used up', () => {
  test('the cap is the 300 map loads a day set in Google Cloud', async () => {
    const { DAILY_CAP } = await load()
    expect(DAILY_CAP).toBe(300)
  })
  test.each([
    [{ maps: 0, viewers: 0 }, false],
    [{ maps: 299, viewers: 120 }, false],
    [{ maps: 300, viewers: 120 }, true],
    [{ maps: 120, viewers: 300 }, true],
    [{ maps: 412 }, true],
    [{}, false],
    [null, false], // the counts couldn't be read: never stop anyone playing
  ])('%j: %s', async (loads, used) => {
    const { capReached } = await load()
    expect(capReached(loads)).toBe(used)
  })
})

describe('reading today\'s loads', () => {
  test('asks for just the two counters, for the Pacific day', async () => {
    vi.setSystemTime(new Date('2026-12-16T05:00:00Z')) // still the 15th in California
    const fetch = vi.fn(async (url) => ({ ok: true, json: async () => (url.includes('/maps.') ? 301 : 140) }))
    vi.stubGlobal('fetch', fetch)
    const { fetchTodayLoads } = await load()
    expect(await fetchTodayLoads()).toEqual({ maps: 301, viewers: 140 })
    expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
      'https://stats.test/stats/daily/2026-12-15/maps.json',
      'https://stats.test/stats/daily/2026-12-15/viewers.json',
    ])
    vi.useRealTimers()
  })
  test('a day with nothing counted yet is zero', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => null })))
    const { fetchTodayLoads } = await load()
    expect(await fetchTodayLoads()).toEqual({ maps: 0, viewers: 0 })
  })
  test.each([
    ['a refused read', async () => ({ ok: false, json: async () => ({ error: 'Permission denied' }) })],
    ['no connection', async () => { throw new Error('offline') }],
  ])('%s gives null, so nobody is stopped', async (_, answer) => {
    vi.stubGlobal('fetch', vi.fn(answer))
    const { fetchTodayLoads } = await load()
    expect(await fetchTodayLoads()).toBeNull()
  })
})

describe('when the loads come back', () => {
  test.each([
    ['in winter, midnight Pacific is 08:00 UTC', '2026-12-15T20:00:00Z', '2026-12-16T08:00:00.000Z'],
    ['just before midnight Pacific', '2026-12-16T07:59:00Z', '2026-12-16T08:00:00.000Z'],
    ['just after it', '2026-12-16T08:01:00Z', '2026-12-17T08:00:00.000Z'],
    ['in summer, 07:00 UTC', '2026-07-04T18:00:00Z', '2026-07-05T07:00:00.000Z'],
    ['the night the clocks go back', '2026-11-01T12:00:00Z', '2026-11-02T08:00:00.000Z'],
    ['the night the clocks go forward', '2026-03-08T06:00:00Z', '2026-03-08T08:00:00.000Z'],
  ])('%s', async (_, now, reset) => {
    const { nextReset } = await load()
    expect(nextReset(new Date(now).getTime()).toISOString()).toBe(reset)
  })
  test('says the time on the player\'s own clock', async () => {
    const { resetTime } = await load()
    expect(resetTime(Date.parse('2026-12-15T20:00:00Z'), { timeZone: 'America/Denver', locale: 'en-US' })).toBe('1:00 AM')
    expect(resetTime(Date.parse('2026-12-15T20:00:00Z'), { timeZone: 'Europe/London', locale: 'en-GB' })).toBe('8:00')
  })
})

describe('who would use up a load by playing', () => {
  test('only a visit that has yet to open the map or Street View', async () => {
    const { needsLoads } = await load()
    expect(needsLoads({ maps: 0, viewers: 0 })).toBe(true)
    expect(needsLoads({ maps: 1, viewers: 0 })).toBe(true)
    expect(needsLoads({ maps: 0, viewers: 1 })).toBe(true)
    expect(needsLoads({ maps: 1, viewers: 1 })).toBe(false)
  })
})
