import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, test, vi } from 'vitest'

const rule = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8')).rules.stats.daily.$date.$key['.write']
const allowed = new RegExp(rule.match(/\$key\.matches\(\/(.*?)\/\)/)[1])

/** The counters as the live site runs them, unless told otherwise. */
async function load({ host = 'game.test', live = true, phone = false } = {}) {
  vi.resetModules()
  vi.stubEnv('PROD', live)
  vi.stubEnv('VITE_FIREBASE_DATABASE_URL', 'https://stats.test/')
  const matchMedia = (query) => ({ matches: phone && query === '(max-width: 639px), (max-height: 500px)' })
  vi.stubGlobal('window', { location: { hostname: host }, matchMedia })
  vi.stubGlobal('fetch', vi.fn(async () => ({})))
  return import('../../src/lib/usage')
}
const sent = () => {
  const [url, { body, ...options }] = fetch.mock.calls.at(-1)
  return { url, options, counts: Object.fromEntries(Object.entries(JSON.parse(body)).map(([k, v]) => [k, v['.sv'].increment])) }
}

describe('only the live site counts', () => {
  test.each([
    [{ host: 'game.test' }, true],
    [{ host: 'localhost' }, false],
    [{ host: '127.0.0.1' }, false],
    [{ host: 'game--preview-ab12.test' }, false],
    [{ live: false }, false],
  ])('%j: %s', async (where, counts) => {
    const { count, isLiveSite } = await load(where)
    expect(isLiveSite()).toBe(counts)
    count({ visits: 1 })
    expect(fetch).toHaveBeenCalledTimes(counts ? 1 : 0)
  })
})

describe('what is sent', () => {
  let usage
  beforeEach(async () => {
    usage = await load()
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 16, 7, 59) })
    return () => vi.useRealTimers()
  })
  test('days follow Pacific time', () => {
    expect(usage.dayOf()).toBe('2026-12-15')
    expect(usage.dayOf(Date.UTC(2026, 11, 16, 8))).toBe('2026-12-16')
    usage.count({ visits: 1, maps: 0 })
    expect(sent()).toEqual({
      url: 'https://stats.test/stats/daily/2026-12-15.json?print=silent', options: { method: 'PATCH', keepalive: true }, counts: { visits: 1 },
    })
  })
  test('nothing at all if every amount is 0', () => {
    usage.count({ visits: 0 })
    expect(fetch).not.toHaveBeenCalled()
  })
  test('a failed request causes no error', async () => {
    fetch.mockRejectedValue(new Error('offline'))
    expect(() => usage.count({ visits: 1 })).not.toThrow()
  })
  test('a game and its settings', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({ resolvedOptions: () => ({ timeZone: 'America/Denver' }), format: () => '2026-12-15' })
    usage.countGame({ region: 'usa', movement: 'none', timeLimit: 300, rounds: 3, speed: true })
    expect(sent().counts).toEqual({ games: 1, 'region-usa': 1, 'movement-none-speed': 1, 'limit-300': 1, 'length-3': 1, 'tz-America|Denver': 1 })
  })
  test('a round and its points', () => {
    usage.countRound({ movement: 'move', timeLimit: 0 }, 1234)
    expect(sent().counts).toEqual({ 'rounds-move-accuracy': 1, 'points-move-accuracy': 1234 })
    usage.countRound({ movement: 'move', timeLimit: 0 }, 0)
    expect(sent().counts).toEqual({ 'rounds-move-accuracy': 1 })
  })
  test("a single player round's country, and nothing if it can't be placed", async () => {
    vi.doMock('../../src/lib/pickAreas', () => ({ countryAt: async ({ lat }) => (lat ? "Côte d'Ivoire" : null) }))
    await usage.countPick({ region: 'world', movement: 'none' }, { lat: 7, lng: -5 })
    expect(sent().counts).toEqual({ 'pick-world-none-CotedIvoire': 1 })
    await usage.countPick({ region: 'world', movement: 'none' }, { lat: 0, lng: 0 })
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.doUnmock('../../src/lib/pickAreas')
  })
  test('every counter is one the database accepts, in any time zone', () => {
    const zones = Intl.supportedValuesOf('timeZone').map(usage.zoneKey)
    expect(zones.filter((z) => !allowed.test(z) || z.length > 43)).toEqual([])
    expect(usage.zoneKey('Not a zone!')).toBe('tz-Unknown')
    expect(usage.zoneKey(null)).toBe('tz-Unknown')
    for (const region of ['world', 'usa', 'europe', 'asia', 'africa'])
      for (const movement of ['move', 'none'])
        for (const timeLimit of [0, 60, 300, 5400, 10800])
          for (const rounds of [1, 5, 10, 212]) {
            usage.countGame({ region, movement, timeLimit, rounds, speed: true })
            expect(Object.keys(sent().counts).filter((k) => !allowed.test(k))).toEqual([])
          }
  })
})

describe('the device type', () => {
  test('a phone, by the same test the game uses for its phone layout', async () => {
    expect((await load({ phone: true })).deviceOf()).toBe('phone')
  })
  test('otherwise a desktop or tablet, also when the browser cannot say', async () => {
    const usage = await load()
    expect(usage.deviceOf()).toBe('wide')
    window.matchMedia = undefined
    expect(usage.deviceOf()).toBe('wide')
  })
})
