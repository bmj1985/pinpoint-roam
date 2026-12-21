import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { dailyLimit, monthSoFar, rollingLimit, run } from '../../job/index.js'

const at = (iso) => Date.parse(iso)
const LIMIT = 'projects/969/services/maps-backend.googleapis.com/consumerQuotaMetrics/maps-backend.googleapis.com%2Fbillable_default/limits/%2Fd%2Fproject'

describe('the limit for a day', () => {
  test.each([
    ["Brandon's example: December 21, 685 used, 11 days left", { used: 685, daysLeft: 11 }, 755],
    ['the first of a 31 day month', { used: 0, daysLeft: 31 }, 290],
    ['quiet days carry forward', { used: 0, daysLeft: 15 }, 600],
    ['busy days are paid back', { used: 6000, daysLeft: 15 }, 200],
    ['never more than 1,000 in one day', { used: 500, daysLeft: 1 }, 1000],
    ['nothing left', { used: 9000, daysLeft: 3 }, 0],
    ['more than everything used', { used: 9400, daysLeft: 3 }, 0],
    ['no count from Google: no more than the old 300', { used: null, daysLeft: 2 }, 300],
    ['no count from Google, early in the month', { used: null, daysLeft: 31 }, 290],
  ])('%s', (_, given, limit) => expect(dailyLimit(given)).toBe(limit))

  test('a month that uses its whole limit every day stays inside 9,000', () => {
    let used = 0
    for (let daysLeft = 31; daysLeft; daysLeft--) used += dailyLimit({ used, daysLeft })
    expect(used).toBeLessThanOrEqual(9000)
    expect(used).toBeGreaterThan(8900)
  })
})

describe('the month so far, in Pacific days', () => {
  test.each([
    ['late on December 20 in California', '2026-12-21T06:14:00Z', { day: '2026-12-20', daysLeft: 12, monthStart: '2026-12-01T08:00:00.000Z', dayStart: '2026-12-20T08:00:00.000Z' }],
    ['just after midnight there', '2026-12-21T08:05:00Z', { day: '2026-12-21', daysLeft: 11, monthStart: '2026-12-01T08:00:00.000Z', dayStart: '2026-12-21T08:00:00.000Z' }],
    ['the last day of the month', '2027-01-01T07:59:00Z', { day: '2026-12-31', daysLeft: 1, monthStart: '2026-12-01T08:00:00.000Z', dayStart: '2026-12-31T08:00:00.000Z' }],
    ['the first of the next', '2027-01-01T08:05:00Z', { day: '2027-01-01', daysLeft: 31, monthStart: '2027-01-01T08:00:00.000Z', dayStart: '2027-01-01T08:00:00.000Z' }],
    ['a month in which the clocks go forward', '2027-03-20T12:00:00Z', { day: '2027-03-20', daysLeft: 12, monthStart: '2027-03-01T08:00:00.000Z', dayStart: '2027-03-20T07:00:00.000Z' }],
    ['the day they go back', '2026-11-01T20:00:00Z', { day: '2026-11-01', daysLeft: 30, monthStart: '2026-11-01T07:00:00.000Z', dayStart: '2026-11-01T07:00:00.000Z' }],
    ['February in a leap year', '2028-02-29T20:00:00Z', { day: '2028-02-29', daysLeft: 1, monthStart: '2028-02-01T08:00:00.000Z', dayStart: '2028-02-29T08:00:00.000Z' }],
  ])('%s', (_, now, expected) => {
    const { day, daysLeft, monthStart, dayStart } = monthSoFar(at(now))
    expect({ day, daysLeft, monthStart: new Date(monthStart).toISOString(), dayStart: new Date(dayStart).toISOString() }).toEqual(expected)
  })
})

/** Google, as the job sees it. */
function google({ before = 685, today = 12, limit = 300, override = true, update = { done: true }, save = 200 } = {}) {
  const calls = []
  const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) })
  const state = { limit }
  const fetch = vi.fn(async (address, options = {}) => {
    const url = new URL(address)
    const method = options.method ?? 'GET'
    const body = options.body && JSON.parse(options.body)
    calls.push({ method, url, body, options })
    if (url.hostname === 'metadata.google.internal') return json({ access_token: url.searchParams.get('scopes') ? 'database-token' : 'cloud-token' })
    if (url.hostname === 'monitoring.googleapis.com') {
      const [start, end] = ['startTime', 'endTime'].map((k) => url.searchParams.get(`interval.${k}`))
      const count = end === '2026-12-21T08:00:00.000Z' ? before : today
      if (count === null) return json({})
      const point = (endTime, loads) => ({ interval: { endTime }, value: { int64Value: String(loads) } })
      return json({ timeSeries: [{
        metric: { labels: { method: 'loadMap' } },
        // Newest first, as Google sends them, and one that belongs to the time before.
        points: [point(end, 5), point(new Date(Date.parse(start) + 60_000).toISOString(), count - 5), point(start, 400)],
      }] })
    }
    if (url.hostname === 'serviceusage.googleapis.com') {
      if (method === 'GET' && url.pathname.includes('/operations/')) return json({ name: 'operations/1', done: true })
      if (method === 'GET') return json({ name: LIMIT, quotaBuckets: [{ effectiveLimit: String(state.limit), ...(override && { consumerOverride: { name: `${LIMIT}/consumerOverrides/abc`, overrideValue: String(state.limit) } }) }] })
      if (!update.error) state.limit = Number(body.overrideValue)
      return json({ name: 'operations/1', ...update })
    }
    if (url.hostname === 'game.test') return json(null, save)
    throw new Error(`unexpected ${address}`)
  })
  const sent = (method, host) => calls.filter((c) => c.method === method && c.url.hostname === host)
  return { fetch, calls, sent, state }
}
const NOW = at('2026-12-21T08:05:00Z')
const go = (g, more) => run({ project: 'maps', database: 'https://game.test/', now: NOW, fetch: g.fetch, wait: async () => {}, ...more })

describe('running the job', () => {
  test("sets Google's limit from this month's loads, then tells the game", async () => {
    const g = google()
    expect(await go(g)).toEqual({ day: '2026-12-21', daysLeft: 11, usedBefore: 685, usedToday: 12, was: 300, limit: 755, changed: true })
    const [patch] = g.sent('PATCH', 'serviceusage.googleapis.com')
    expect(patch.url.href).toBe(`https://serviceusage.googleapis.com/v1beta1/${LIMIT}/consumerOverrides/abc?force=true`)
    expect(patch.body).toEqual({ overrideValue: '755' })
    expect(patch.options.headers.Authorization).toBe('Bearer cloud-token')
    const [put] = g.sent('PUT', 'game.test')
    expect(put.url.pathname).toBe('/stats/limit.json')
    expect(put.body).toEqual({ day: '2026-12-21', loads: 755, used: 12, month: 697, at: { '.sv': 'timestamp' } })
    expect(put.options.headers.Authorization).toBe('Bearer database-token')
  })
  test("counts only the Map loads quota, from the month's start to today's", async () => {
    const g = google()
    await go(g)
    const [before, today] = g.sent('GET', 'monitoring.googleapis.com').map((c) => c.url.searchParams)
    expect(before.get('filter')).toContain('serviceruntime.googleapis.com/quota/rate/net_usage')
    expect(before.get('filter')).toContain('maps-backend.googleapis.com/billable_default')
    expect(before.get('interval.endTime')).toBe('2026-12-21T08:00:00.000Z')
    expect(before.get('aggregation.alignmentPeriod')).toBe('3600s')
    expect(today.get('interval.startTime')).toBe('2026-12-21T08:00:00.000Z')
  })
  test('leaves a limit that is already right alone, and still tells the game', async () => {
    const g = google({ limit: 755 })
    expect((await go(g)).changed).toBe(false)
    expect(g.sent('PATCH', 'serviceusage.googleapis.com')).toHaveLength(0)
    expect(g.sent('PUT', 'game.test')).toHaveLength(1)
  })
  test('makes the limit if there is none', async () => {
    const g = google({ override: false })
    await go(g)
    const [post] = g.sent('POST', 'serviceusage.googleapis.com')
    expect(post.url.href).toBe(`https://serviceusage.googleapis.com/v1beta1/${LIMIT}/consumerOverrides?force=true`)
    expect(post.body).toEqual({ overrideValue: '755' })
  })
  test('waits for a change that takes Google a moment', async () => {
    const g = google({ update: { done: false } })
    expect((await go(g)).changed).toBe(true)
  })
  test('on the 1st there is nothing to add up yet', async () => {
    const g = google({ today: 4 })
    expect(await go(g, { now: at('2027-01-01T08:05:00Z') })).toMatchObject({ usedBefore: 0, limit: 290 })
  })
  test('with no count from Google, goes no higher than 300', async () => {
    expect(await go(google({ before: null, today: null }))).toMatchObject({ usedBefore: null, usedToday: 0, limit: 300 })
  })
  test("without a count for the month, doesn't save a wrong one", async () => {
    const g = google({ before: null })
    await go(g)
    expect(g.sent('PUT', 'game.test')[0].body.month).toBeNull()
  })
  test('a trial run changes nothing', async () => {
    const g = google()
    expect(await go(g, { dry: true })).toMatchObject({ was: 300, limit: 755, changed: false })
    expect(g.calls.filter((c) => c.method !== 'GET')).toHaveLength(0)
  })
  test("a trial run shows each day's loads, to check against Google's own reports", async () => {
    // A load in the hour that ends at midnight belongs to the day before it.
    expect((await go(google(), { dry: true })).byDay).toEqual({ loadMap: { '2026-12-01': 680, '2026-12-20': 5, '2026-12-21': 12 } })
    expect(await go(google())).not.toHaveProperty('byDay')
  })
  test("doesn't tell the game about a limit Google refused", async () => {
    const g = google({ update: { done: true, error: { message: 'no permission' } } })
    await expect(go(g)).rejects.toThrow('no permission')
    expect(g.sent('PUT', 'game.test')).toHaveLength(0)
  })
  test('fails out loud if the game cannot be told', async () => {
    await expect(go(google({ save: 401 }))).rejects.toThrow('401')
  })
})

describe('the web address Google calls every hour', () => {
  beforeEach(() => {
    vi.stubEnv('MAPS_PROJECT', 'maps')
    vi.stubEnv('GAME_DATABASE', 'https://game.test')
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.unstubAllEnvs())
  const response = () => {
    const res = { status: vi.fn(() => res), json: vi.fn(() => res) }
    return res
  }
  test('answers 500 when it fails, so the schedule counts it as failed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    const res = response()
    await rollingLimit({ body: {} }, res)
    expect(res.status).toHaveBeenCalledWith(500)
    expect(console.error).toHaveBeenCalled()
  })
  test('answers with what it did, or would do', async () => {
    const g = google()
    vi.stubGlobal('fetch', g.fetch)
    const res = response()
    await rollingLimit({ body: { dry: true } }, res)
    expect(res.json.mock.calls[0][0]).toMatchObject({ changed: false })
    expect(g.sent('PATCH', 'serviceusage.googleapis.com')).toHaveLength(0)
  })
})
