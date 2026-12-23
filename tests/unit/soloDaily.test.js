// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { soloSettings, soloStats, soloText, verdict } from '../../src/lib/soloDaily'
import { dailyCode, dayIn, dayStarts, nextDay } from '../../src/lib/daily'
import { DAILY_GAME, useGameStore } from '../../src/stores/game'
import { authReady, currentUser } from '../../src/lib/firebase'
import { findRandomPanorama } from '../../src/lib/randomPanorama'

vi.mock('firebase/database', () => import('../support/database.js'))
vi.mock('../../src/lib/firebase', () => import('../support/firebase.js'))
vi.mock('../../src/lib/randomPanorama')
vi.mock('../../src/lib/playerGames')
vi.mock('../../src/lib/usage')

const played = (day, total, more = {}) => ({ [dailyCode(day)]: { day, total, startedAt: 1, finishedAt: 2, rounds: Array(5).fill({ score: total / 5, distanceKm: 100 }), ...more } })

describe('your numbers', () => {
  const TODAY = '2027-01-10'
  test('nothing yet', () => expect(soloStats(null, TODAY)).toMatchObject({ games: 0, average: 0, best: 0, streak: 0, today: null }))
  test('average, best, streaks and the last seven days', () => {
    const stats = soloStats({ ...played('2027-01-02', 9000), ...played('2027-01-03', 10000), ...played('2027-01-04', 11000), ...played('2027-01-09', 12000), ...played(TODAY, 18000) }, TODAY)
    expect(stats).toMatchObject({ games: 5, average: 12000, best: 18000, streak: 2, bestStreak: 3, before: { games: 4, average: 10500, best: 12000 } })
    expect(stats.today.total).toBe(18000)
    expect(stats.week).toEqual([
      { day: '2027-01-04', total: 11000 }, { day: '2027-01-05', total: null }, { day: '2027-01-06', total: null }, { day: '2027-01-07', total: null },
      { day: '2027-01-08', total: null }, { day: '2027-01-09', total: 12000 }, { day: TODAY, total: 18000 },
    ])
  })
  test("yesterday's streak still stands until today is over, and a game cut short doesn't count", () => {
    expect(soloStats({ ...played('2027-01-08', 1), ...played('2027-01-09', 1) }, TODAY).streak).toBe(2)
    const stats = soloStats({ ...played('2027-01-07', 5000), ...played(TODAY, 300, { finishedAt: undefined, rounds: [{ score: 300 }] }) }, TODAY)
    expect(stats).toMatchObject({ games: 1, streak: 0, today: null })
  })
})

describe('your own time and scoring', () => {
  const TODAY = '2027-01-10'
  const FAST = { timeLimit: 60, speed: true, scoring: 8 }
  test('start out as the group daily has them, and only fitting values count', () => {
    const usual = { region: 'world', movement: 'move', rounds: 5, timeLimit: 300, speed: false, scoring: 8 }
    for (const saved of [undefined, null, {}, { timeLimit: 'x' }, { timeLimit: 90 }, { timeLimit: -60 }, { timeLimit: 10860 }]) expect(soloSettings(saved)).toEqual(usual)
    expect(soloSettings(FAST)).toEqual({ ...usual, ...FAST })
    expect(soloSettings({ timeLimit: 0, speed: true })).toEqual({ ...usual, timeLimit: 0, speed: false }) // speed needs a limit
    expect(soloSettings({ ...FAST, region: 'usa', rounds: 10 })).toEqual({ ...usual, ...FAST })
  })
  const mixed = { ...played('2027-01-07', 10000), ...played('2027-01-08', 4000, FAST), ...played('2027-01-09', 12000, { timeLimit: 300, speed: false }) }
  test('one streak and one week, with the average and best of the same settings only', () => {
    expect(soloStats(mixed, TODAY)).toMatchObject({ games: 3, streak: 3, bestStreak: 3, average: 11000, best: 12000, same: 2 })
    expect(soloStats(mixed, TODAY, FAST)).toMatchObject({ games: 3, streak: 3, average: 4000, best: 4000, same: 1, before: { games: 1, average: 4000 } })
    expect(soloStats(mixed, TODAY, FAST).week.filter((d) => d.total != null)).toHaveLength(3)
    expect(soloStats(mixed, TODAY, { timeLimit: 0, speed: false })).toMatchObject({ games: 3, streak: 3, average: 0, best: 0, same: 0 })
  })
  test("today's game goes by the settings it was started with, whatever is chosen now", () => {
    const stats = soloStats({ ...mixed, ...played(TODAY, 5000, FAST) }, TODAY, { timeLimit: 300, speed: false })
    expect(stats).toMatchObject({ settings: FAST, average: 4500, best: 5000, same: 2 })
    expect(verdict(stats)).toBe('New personal best! 1,000 more than your last one.')
    const started = { [dailyCode(TODAY)]: { day: TODAY, startedAt: 1, total: 0, ...FAST } }
    expect(soloStats({ ...mixed, ...started }, TODAY)).toMatchObject({ settings: FAST, today: null, average: 4000 })
  })
  test('games from before the scoring went by the time limit are averaged apart, unless their points are the same', () => {
    const OLD = { ...FAST, scoring: 7 }
    const old = { ...played('2027-01-08', 4000, OLD), ...played('2027-01-09', 6000, FAST) }
    expect(soloStats(old, TODAY, FAST)).toMatchObject({ games: 2, same: 1, average: 6000, rescored: true })
    expect(soloStats(mixed, TODAY, FAST).rescored).toBe(false)
    expect(verdict(soloStats({ ...played('2027-01-08', 4000, OLD), ...played(TODAY, 6000, FAST) }, TODAY))).toMatch(/^Your first one with the new scoring\./)
    const five = { ...played('2027-01-08', 4000, { scoring: 7 }), ...played('2027-01-09', 6000, { timeLimit: 300, speed: false, scoring: 8 }) }
    expect(soloStats(five, TODAY)).toMatchObject({ same: 2, average: 5000, rescored: false })
  })
  test('the first with new settings says so', () =>
    expect(verdict(soloStats({ ...mixed, ...played(TODAY, 5000, { timeLimit: 600, speed: false }) }, TODAY))).toBe("Your first one with these settings. Tomorrow you'll have a score to beat."))
})

describe('how today went, against yourself only', () => {
  const D = '2027-01-10'
  const say = (...games) => verdict(soloStats(Object.assign({}, ...games), D))
  test('the first', () => expect(say(played(D, 9000))).toBe("Your first one. Tomorrow you'll have a score to beat."))
  test('a best', () => expect(say(played('2027-01-01', 8000), played(D, 9000))).toBe('New personal best! 1,000 more than your last one.'))
  test('above average', () => expect(say(played('2027-01-01', 8000), played('2027-01-02', 12000), played(D, 11000))).toBe('1,000 above your average.'))
  test('below: only what there is to beat tomorrow', () => expect(say(played('2027-01-01', 8000), played(D, 3000))).toBe('8,000 is the average to beat tomorrow.'))
  test('the closest guess yet is worth a mention too', () => {
    const close = { rounds: [{ score: 600, distanceKm: 16.09344 }, ...Array(4).fill({ score: 600, distanceKm: 900 })] }
    expect(say(played('2027-01-01', 8000), played(D, 3000, close))).toBe('8,000 is the average to beat tomorrow. Closest guess yet: 10.0 mi.')
  })
})

test('sharing gives the score and a square a round, and nothing about the places', () => {
  const rounds = [5000, 3000, 100, 0, 4000].map((score) => ({ score, lat: 12.34, lng: 56.78, distanceKm: 987 }))
  expect(soloText({ day: '2026-12-21', total: 12100, rounds }, 'https://x.test/single')).toBe(
    'luke is n00b: my daily, Mon, Dec 21\n12,100 points\n🟩🟨🟧⬛🟩\nPlay yours: https://x.test/single')
  expect(soloText({ day: '2026-12-21', total: 12100, rounds, settings: soloSettings() }, 'x')).not.toContain('min')
  expect(soloText({ day: '2026-12-21', total: 12100, rounds, settings: soloSettings({ timeLimit: 120, speed: true }) }, 'x')).toContain('12,100 points · 2 min per round · speed counts\n')
})

describe('playing it', () => {
  const today = dayIn()
  const code = dailyCode(today)
  const PLACES = Array.from({ length: 5 }, (_, i) => ({ panoId: `p${i}`, lat: i, lng: 0 }))
  const db = () => JSON.parse(sessionStorage.getItem('test:database')).data
  const mine = () => db().soloResults?.me?.[code]
  const store = (data) => sessionStorage.setItem('test:database', JSON.stringify({ data, log: [] }))
  const places = { soloDaily: { [code]: { createdBy: 'luke', opensAt: dayStarts(today), locations: PLACES, ready: true }, [dailyCode(nextDay(today))]: { ready: true } } }
  let game
  const open = () => { setActivePinia(createPinia()); game = useGameStore() }
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    store(places)
    authReady.value = true
    currentUser.value = { uid: 'me', name: 'Test Player' }
    findRandomPanorama.mockReset().mockImplementation(async () => ({ panoId: 'new', lat: 9, lng: 9, description: 'x' }))
    open()
  })

  test('five saved places, each round saved as it is played, then finished for the day', async () => {
    expect(await game.startDaily()).toBe(true)
    expect(game).toMatchObject({ phase: 'playing', daily: today, code: DAILY_GAME })
    expect(game.settings).toMatchObject({ rounds: 5, timeLimit: 300, region: 'world' })
    expect(mine()).toMatchObject({ day: today, total: 0, roundStartedAt: expect.any(Number) })
    for (let i = 0; i < 5; i++) {
      expect(game.currentRound.location).toEqual(PLACES[i])
      await game.submitGuess({ lat: i, lng: 0 })
      await vi.waitFor(() => expect(mine().rounds[i]).toMatchObject({ score: 5000, lat: i, lng: 0 }))
      await game.nextRound()
    }
    expect(game.phase).toBe('summary')
    await vi.waitFor(() => expect(mine()).toMatchObject({ total: 25000, finishedAt: expect.any(Number) }))
    expect(findRandomPanorama).not.toHaveBeenCalled()
  })
  test('a new day\'s searches share their countries, so none comes up twice, and only the places are saved', async () => {
    store({})
    expect(await game.startDaily()).toBe(true)
    const lists = findRandomPanorama.mock.calls.slice(0, 5).map(([, , { taken }]) => taken)
    expect(lists).toHaveLength(5)
    expect(new Set(lists).size).toBe(1)
    expect(game.currentRound.location).toEqual({ panoId: 'new', lat: 9, lng: 9 })
  })
  describe('with your own time and scoring', () => {
    const FAST = { timeLimit: 120, speed: true }
    const mineIs = (daily, more = {}) => store({ ...places, players: { me: { daily } }, ...more })
    test('it plays by them, and saves them with the result', async () => {
      mineIs(FAST)
      await game.startDaily()
      expect(game.settings).toMatchObject({ ...FAST, rounds: 5, region: 'world', movement: 'move' })
      expect(mine()).toMatchObject({ day: today, ...FAST, scoring: 8 })
      expect(game.currentRound.location).toEqual(PLACES[0]) // the same places as everyone
    })
    test('without any, the usual ones are saved', async () => {
      await game.startDaily()
      expect(mine()).toMatchObject({ timeLimit: 300, speed: false })
    })
    test('one already started keeps the settings it started with', async () => {
      const started = { day: today, startedAt: 1, total: 0, roundStartedAt: Date.now() }
      mineIs(FAST, { soloResults: { me: { [code]: { ...started, timeLimit: 600, speed: false } } } })
      await game.startDaily()
      expect(game.settings).toMatchObject({ timeLimit: 600, speed: false })
      mineIs(FAST, { soloResults: { me: { [code]: started } } }) // from before there was a choice
      open()
      await game.startDaily()
      expect(game.settings).toMatchObject({ timeLimit: 300, speed: false, scoring: 7 })
    })
  })
  test('opening it again the same day shows the result, with no second go', async () => {
    store({ ...places, soloResults: { me: played(today, 10000) } })
    await game.startDaily()
    expect(game).toMatchObject({ phase: 'summary', totalScore: 10000 })
    expect(game.rounds).toHaveLength(5)
  })
  test('another device carries on with the round, its clock still running', async () => {
    const roundStartedAt = Date.now() - 60_000
    store({ ...places, soloResults: { me: { [code]: { day: today, startedAt: 1, total: 4000, roundStartedAt, rounds: [{ lat: 1, lng: 1, distanceKm: 400, score: 4000 }] } } } })
    await game.startDaily()
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 1, totalScore: 4000 })
    expect(game.currentRound).toMatchObject({ location: PLACES[1], startedAt: roundStartedAt })
  })
  test('exiting stops the clock, and any device carries on from there', async () => {
    const roundStartedAt = Date.now() - 60_000
    const paused = () => mine().pausedAfter
    store({ ...places, soloResults: { me: { [code]: { day: today, startedAt: 1, total: 0, roundStartedAt } } } })
    await game.startDaily()
    expect(game.exitQuestion).toMatch(/clock stops/)
    game.reset()
    await vi.waitFor(() => expect(paused()).toBeGreaterThanOrEqual(60_000))
    expect(paused()).toBeLessThan(62_000)
    expect(mine().roundStartedAt).toBeUndefined()
    const before = paused()
    await new Promise((r) => setTimeout(r, 300))
    open() // another device
    await game.startDaily()
    expect(game.phase).toBe('playing')
    expect(Math.abs(Date.now() - game.currentRound.startedAt - before)).toBeLessThan(250)
    await vi.waitFor(() => expect(mine().roundStartedAt).toBe(game.currentRound.startedAt))
    expect(paused()).toBeUndefined()
  })
  test('carrying on right after exiting waits for the pause to be saved', async () => {
    await game.startDaily()
    game.reset()
    await game.startDaily()
    expect(game.phase).toBe('playing')
    await vi.waitFor(() => expect(mine().roundStartedAt).toBe(game.currentRound.startedAt))
    expect(mine().pausedAfter).toBeUndefined()
  })
  test("exiting on a device that's behind leaves the round being played elsewhere alone", async () => {
    await game.startDaily()
    const elsewhere = { day: today, startedAt: 1, total: 4000, roundStartedAt: 123, rounds: [{ lat: 1, lng: 1, distanceKm: 400, score: 4000 }] }
    store({ ...places, soloResults: { me: { [code]: elsewhere } } })
    game.reset()
    await new Promise((r) => setTimeout(r, 100))
    expect(mine()).toEqual(elsewhere)
  })
  test('left between rounds: back to the last result', async () => {
    store({ ...places, soloResults: { me: { [code]: { day: today, startedAt: 1, total: 0, rounds: [{ timedOut: true, score: 0 }] } } } })
    await game.startDaily()
    expect(game).toMatchObject({ phase: 'result', currentIndex: 0 })
    expect(game.currentRound).toMatchObject({ guess: null, score: 0 })
  })
  test("a reload never starts one you haven't", async () => {
    expect(await game.startDaily({ resume: true })).toBe(false)
    expect(game.phase).toBe('menu')
    expect(mine()).toBeUndefined()
  })
  test('the first player of the day finds the places, and tomorrow\'s are found ahead', async () => {
    store({})
    await game.startDaily()
    expect(db().soloDaily[code]).toMatchObject({ createdBy: 'me', opensAt: dayStarts(today), ready: true })
    expect(db().soloDaily[code].locations).toHaveLength(5)
    await vi.waitFor(() => expect(db().soloDaily[dailyCode(nextDay(today))]).toMatchObject({ opensAt: dayStarts(nextDay(today)), ready: true }))
  })
  test('needs a sign-in', async () => {
    currentUser.value = null
    expect(await game.startDaily()).toBe(false)
    expect(game).toMatchObject({ phase: 'menu', error: 'Sign in with Google to play your daily.' })
  })
  test("a start the database refuses isn't played", async () => {
    sessionStorage.setItem('test:refuse-writes', 'yes')
    expect(await game.startDaily()).toBe(false)
    expect(game.phase).toBe('menu')
    expect(game.error).toMatch(/Couldn't start your daily/)
  })
  test('a refused save after leaving opens nothing', async () => {
    await game.startDaily()
    sessionStorage.setItem('test:refuse-writes', 'yes')
    await game.submitGuess(null)
    game.reset()
    await new Promise((r) => setTimeout(r, 100))
    expect(game).toMatchObject({ phase: 'menu', daily: '', error: '' })
  })
  test('leaving goes back to the settings you had, and says you can carry on', async () => {
    const before = { ...game.settings, region: 'usa' }
    game.settings = before
    await game.startDaily()
    expect(game.exitQuestion).toMatch(/carry on/)
    game.reset()
    expect(game).toMatchObject({ phase: 'menu', daily: '' })
    expect(game.settings).toEqual(before)
    expect(game.exitQuestion).not.toMatch(/daily/)
    expect(mine()).toBeDefined()
  })
})
