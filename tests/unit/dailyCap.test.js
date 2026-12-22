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
  test.each([
    [{ used: 0, limit: 755 }, false],
    [{ used: 754, limit: 755 }, false],
    [{ used: 755, limit: 755 }, true],
    [{ used: 0, limit: 0 }, true], // the month's loads are gone
    [null, false], // the counts couldn't be read: never stop anyone playing
  ])('%j: %s', async (loads, used) => {
    const { capReached } = await load()
    expect(capReached(loads)).toBe(used)
  })
})

describe('reading today\'s loads', () => {
  const DAY = '2026-12-15'
  /** The database's answers, by the end of the path. */
  const answers = (values) => vi.fn(async (url) => {
    const value = values[url.match(/(\w+)\.json$/)[1]]
    return value === 'refused' ? { ok: false, status: 401 } : { ok: true, json: async () => value ?? null }
  })
  const today = async (values) => {
    vi.setSystemTime(new Date('2026-12-16T05:00:00Z')) // still the 15th in California
    vi.stubGlobal('fetch', answers(values))
    const { fetchTodayLoads } = await load()
    return fetchTodayLoads()
  }
  afterEach(() => vi.useRealTimers())

  test('asks for just the limit and the two counters, for the Pacific day', async () => {
    await today({})
    expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
      'https://stats.test/stats/daily/2026-12-15/maps.json',
      'https://stats.test/stats/daily/2026-12-15/viewers.json',
      'https://stats.test/stats/limit.json',
    ])
  })
  test("maps and Street View count together, as in Google's limit", async () =>
    expect(await today({ maps: 180, viewers: 121, limit: { day: DAY, loads: 755, used: 20 } })).toEqual({ used: 301, limit: 755 }))
  test("Google's own count is used when it's higher: it sees loads the game doesn't", async () =>
    expect(await today({ maps: 95, viewers: 40, limit: { day: DAY, loads: 755, used: 226 } })).toEqual({ used: 226, limit: 755 }))
  test("the game's own count only goes so far past Google's, since anyone can add to it", async () =>
    expect(await today({ maps: 5000, viewers: 5000, limit: { day: DAY, loads: 755, used: 20 } })).toEqual({ used: 320, limit: 755 }))
  test("yesterday's count is not today's, but its limit stands until the job sets another", async () =>
    expect(await today({ maps: 2, viewers: 1, limit: { day: '2026-12-14', loads: 400, used: 390 } })).toEqual({ used: 3, limit: 400 }))
  test('a limit of nothing is a limit', async () =>
    expect(await today({ limit: { day: DAY, loads: 0, used: 0 } })).toEqual({ used: 0, limit: 0 }))
  test.each([['no limit saved yet', null], ['a limit that can\'t be read', 'refused']])('%s: the 300 a day set by hand', async (_, limit) =>
    expect(await today({ maps: 5, viewers: 4, limit })).toEqual({ used: 9, limit: 300 }))
  test('counters that can\'t be read give null, so nobody is stopped', async () =>
    expect(await today({ maps: 'refused' })).toBeNull())
  test('so does no connection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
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
