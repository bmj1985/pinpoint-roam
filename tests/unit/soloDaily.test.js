// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { soloSettings, soloStats, soloText, verdict } from '../../src/lib/soloDaily'
import { dailyCode, dayIn, dayStarts, nextDay, previousDay, TRACK_IDS, TRACKS, trackOfGame } from '../../src/lib/daily'
import { serveOutlines } from '../support/outlines'
import { useGameStore } from '../../src/stores/game'
import { authReady, currentUser } from '../../src/lib/firebase'
import { findRandomPanorama } from '../../src/lib/randomPanorama'
import { countPick, countRound } from '../../src/lib/usage'

vi.mock('firebase/database', () => import('../support/database.js'))
vi.mock('../../src/lib/firebase', () => import('../support/firebase.js'))
vi.mock('../../src/lib/randomPanorama')
vi.mock('../../src/lib/playerGames')
vi.mock('../../src/lib/usage')

const DAILY_NOW = { timeLimit: 180, speed: false, scoring: 8 }
const scoringOf = (track) => ({ daily: 8, hare: 14, tortoise: 15 })[track]
const settingsOf = (track) => ({ ...TRACKS[track].settings, scoring: scoringOf(track) })
/** A finished game on a track, with that track's settings unless `more` says otherwise. */
const playedOn = (track, day, total, more = {}) => {
  const { rounds, timeLimit, speed, scoring } = settingsOf(track)
  return { [dailyCode(day, track)]: { day, total, startedAt: 1, finishedAt: 2, timeLimit, speed, scoring, rounds: Array(rounds).fill({ score: total / rounds, distanceKm: 100 }), ...more } }
}
const played = (day, total, more) => playedOn('daily', day, total, more)
/** A result from before players had a choice, which has no settings saved. */
const oldest = (day, total) => played(day, total, { timeLimit: undefined, speed: undefined, scoring: undefined })

describe('your numbers', () => {
  const TODAY = '2027-01-10'
  test('nothing yet', () => {
    const stats = soloStats(null, TODAY)
    expect(Object.keys(stats)).toEqual(TRACK_IDS)
    for (const id of TRACK_IDS) expect(stats[id]).toMatchObject({ streak: 0, bestStreak: 0, games: 0, average: 0, best: 0, today: null, settings: settingsOf(id) })
  })
  test('average, best, streaks and the last seven days', () => {
    const { daily } = soloStats({ ...played('2027-01-02', 9000), ...played('2027-01-03', 10000), ...played('2027-01-04', 11000), ...played('2027-01-09', 12000), ...played(TODAY, 18000) }, TODAY)
    expect(daily).toMatchObject({ streak: 2, bestStreak: 3, games: 5, average: 12000, best: 18000, before: { games: 4, average: 10500, best: 12000 } })
    expect(daily.today.total).toBe(18000)
    expect(daily.week).toEqual([
      { day: '2027-01-04', total: 11000 }, { day: '2027-01-05', total: null }, { day: '2027-01-06', total: null }, { day: '2027-01-07', total: null },
      { day: '2027-01-08', total: null }, { day: '2027-01-09', total: 12000 }, { day: TODAY, total: 18000 },
    ])
  })
  test("yesterday's streak still stands until today is over, and a game cut short doesn't count", () => {
    expect(soloStats({ ...played('2027-01-08', 1), ...played('2027-01-09', 1) }, TODAY).daily.streak).toBe(2)
    const stats = soloStats({ ...played('2027-01-07', 5000), ...played(TODAY, 300, { finishedAt: undefined, rounds: [{ score: 300 }] }) }, TODAY)
    expect(stats.daily).toMatchObject({ streak: 0, games: 1, today: null })
  })
  test('each game has its own streak and scores', () => {
    const tracks = soloStats({
      ...played('2027-01-07', 10000), ...playedOn('hare', '2027-01-08', 4000), ...playedOn('tortoise', '2027-01-09', 14000),
      ...playedOn('hare', TODAY, 6000), ...played(TODAY, 20000),
    }, TODAY)
    expect(tracks.hare).toMatchObject({ streak: 1, games: 2, average: 5000, best: 6000, before: { games: 1, average: 4000 } })
    expect(tracks.daily).toMatchObject({ streak: 1, bestStreak: 1, games: 2, average: 15000, best: 20000 })
    expect(tracks.tortoise).toMatchObject({ streak: 1, games: 1, average: 14000, best: 14000, today: null })
    expect(tracks.hare.week.map((d) => d.total)).toEqual([null, null, null, null, 4000, null, 6000])
  })
  test('three rounds finish a Tortoise, even one closed on its last result, but not the others', () => {
    const three = { finishedAt: undefined, rounds: Array(3).fill({ score: 1000, distanceKm: 100 }) }
    const tracks = soloStats(Object.assign({}, ...TRACK_IDS.map((id) => playedOn(id, TODAY, 3000, three))), TODAY)
    expect(TRACK_IDS.filter((id) => tracks[id].today)).toEqual(['tortoise'])
  })
})

describe('games from when players chose the time and scoring', () => {
  const TODAY = '2027-01-10'
  const FAST = { timeLimit: 60, speed: true, scoring: 8 }
  test('keep the settings they were played with', () => {
    expect(soloSettings('daily')).toEqual({ region: 'world', movement: 'move', rounds: 5, ...DAILY_NOW })
    expect(soloSettings('daily', { startedAt: 1 })).toMatchObject({ rounds: 5, timeLimit: 300, speed: false, scoring: 7 })
    expect(soloSettings('daily', { startedAt: 1, timeLimit: 0, speed: false, scoring: 8 })).toMatchObject({ timeLimit: 0, speed: false, scoring: 8 })
  })
  const before = { ...oldest('2027-01-07', 10000), ...played('2027-01-08', 4000, FAST) }
  test("count for the streak and the daily's games, but not for averages they can't be compared with", () => {
    const tracks = soloStats({ ...before, ...played('2027-01-09', 12000) }, TODAY)
    expect(tracks.daily).toMatchObject({ streak: 3, games: 3, same: 1, average: 12000, best: 12000, rescored: false })
    expect(tracks.daily.week.filter((d) => d.total != null)).toHaveLength(3)
    expect(tracks.hare.games).toBe(0)
  })
  test("today's, started before the change, is compared with the ones like it", () => {
    const { daily } = soloStats({ ...before, ...played(TODAY, 5000, FAST) }, TODAY)
    expect(daily).toMatchObject({ settings: FAST, average: 4500, best: 5000, same: 2 })
    expect(verdict(daily)).toBe('New personal best! 1,000 more than your last one.')
    const started = { [dailyCode(TODAY)]: { day: TODAY, startedAt: 1, total: 0, ...FAST } }
    expect(soloStats({ ...before, ...started }, TODAY).daily).toMatchObject({ settings: FAST, today: null, average: 4000 })
  })
  test("with The Daily's settings but the old scoring are averaged apart", () => {
    const old = played('2027-01-08', 4000, { ...DAILY_NOW, scoring: 7 })
    expect(soloStats({ ...old, ...played('2027-01-09', 6000) }, TODAY).daily).toMatchObject({ games: 2, same: 1, average: 6000, rescored: true })
    expect(verdict(soloStats({ ...old, ...played(TODAY, 6000) }, TODAY).daily)).toMatch(/^Your first one with the new scoring\./)
  })
  test('Hare from when speed took off less is averaged apart', () => {
    const code = (day) => dailyCode(day, 'hare')
    const game = (day, total, scoring) => ({ [code(day)]: { ...played(day, total, { ...FAST, scoring })[dailyCode(day)] } })
    const { hare } = soloStats({ ...game('2027-01-08', 4000, 8), ...game('2027-01-09', 3000, 14) }, TODAY)
    expect(hare).toMatchObject({ games: 2, same: 1, average: 3000, rescored: true })
  })
  test('the first with other settings says so', () =>
    expect(verdict(soloStats({ ...before, ...played(TODAY, 5000) }, TODAY).daily)).toBe("Your first one with these settings. Tomorrow you'll have a score to beat."))
})

describe('how today went, against yourself only', () => {
  const D = '2027-01-10'
  const say = (...games) => verdict(soloStats(Object.assign({}, ...games), D).daily)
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
  expect(soloText({ day: '2026-12-21', track: 'hare', total: 12100, rounds }, 'https://x.test/single')).toBe(
    'luke is n00b: my daily, Hare · Mon, Dec 21\n12,100 points\n🟩🟨🟧⬛🟩\nPlay yours: https://x.test/single')
  expect(soloText({ day: '2026-12-21', track: 'daily', total: 12100, rounds }, 'x')).toMatch(/^luke is n00b: my daily, Mon, Dec 21\n/)
})

describe('playing it', () => {
  const today = dayIn()
  const code = dailyCode(today)
  const PLACES = Array.from({ length: 5 }, (_, i) => ({ panoId: `p${i}`, lat: i, lng: 0 }))
  const db = () => JSON.parse(sessionStorage.getItem('test:database')).data
  const mine = (track) => db().soloResults?.me?.[dailyCode(today, track)]
  const store = (data) => sessionStorage.setItem('test:database', JSON.stringify({ data, log: [] }))
  const places = { soloDaily: Object.fromEntries(TRACK_IDS.flatMap((id) => [
    [dailyCode(today, id), { createdBy: 'luke', opensAt: dayStarts(today), locations: PLACES.slice(0, TRACKS[id].settings.rounds), ready: true }],
    [dailyCode(nextDay(today), id), { ready: true }],
  ])) }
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
    expect(await game.startDaily('daily')).toBe(true)
    expect(game).toMatchObject({ phase: 'playing', daily: today, track: 'daily', code: 'DAILY' })
    expect(game.settings).toMatchObject({ rounds: 5, timeLimit: 180, region: 'world' })
    expect(mine()).toMatchObject({ day: today, total: 0, ...DAILY_NOW, roundStartedAt: expect.any(Number) })
    for (let i = 0; i < 5; i++) {
      expect(game.currentRound.location).toEqual(PLACES[i])
      await game.submitGuess({ lat: i, lng: 0 })
      await vi.waitFor(() => expect(mine().rounds[i]).toMatchObject({ score: 5000, lat: i, lng: 0 }))
      await game.nextRound()
    }
    expect(game.phase).toBe('summary')
    await vi.waitFor(() => expect(mine()).toMatchObject({ total: 25000, finishedAt: expect.any(Number) }))
    expect(findRandomPanorama).not.toHaveBeenCalled()
    expect(countRound).toHaveBeenCalled()
    expect(countPick).not.toHaveBeenCalled() // the admin page goes by the saved places
  })
  test.each([['hare', 'DAILY-HARE'], ['tortoise', 'DAILY-TORTOISE']])('%s has its own settings, places, result and address', async (track, address) => {
    const { rounds, timeLimit, speed } = TRACKS[track].settings
    await game.startDaily(track)
    expect(game).toMatchObject({ phase: 'playing', track, code: address })
    expect(trackOfGame(address)).toBe(track)
    expect(game.settings).toEqual(settingsOf(track))
    expect(mine(track)).toMatchObject({ day: today, timeLimit, speed, scoring: scoringOf(track) })
    for (let i = 0; i < rounds; i++) {
      await game.submitGuess({ lat: i, lng: 0 })
      await game.nextRound()
    }
    expect(game.phase).toBe('summary')
    await vi.waitFor(() => expect(mine(track).finishedAt).toBeDefined())
    expect(TRACK_IDS.filter((id) => mine(id))).toEqual([track])
  })
  test('one track can wait while another is played', async () => {
    await game.startDaily('tortoise')
    await game.submitGuess({ lat: 0, lng: 0 })
    game.reset()
    await game.startDaily('hare')
    expect(game).toMatchObject({ track: 'hare', currentIndex: 0, totalScore: 0 })
    game.reset()
    await game.startDaily('tortoise')
    expect(game).toMatchObject({ track: 'tortoise', phase: 'result', totalScore: 5000 })
  })
  test("one started when players chose the settings keeps them, whatever was chosen", async () => {
    const started = { day: today, startedAt: 1, total: 0, roundStartedAt: Date.now() }
    const withMine = (result) => store({ ...places, players: { me: { daily: { timeLimit: 120, speed: true } } }, soloResults: { me: { [code]: result } } })
    withMine({ ...started, timeLimit: 600, speed: false })
    await game.startDaily('daily')
    expect(game.settings).toMatchObject({ timeLimit: 600, speed: false })
    withMine(started) // from before there was a choice
    open()
    await game.startDaily('daily')
    expect(game.settings).toMatchObject({ timeLimit: 300, speed: false, scoring: 7 })
  })
  test('a new day\'s searches share their countries, so none comes up twice, and only the places are saved', async () => {
    store({})
    expect(await game.startDaily('daily')).toBe(true)
    // Tomorrow's places for each track are looked for at the same time, with countries of their own.
    const searches = Map.groupBy(findRandomPanorama.mock.calls, ([, , { taken }]) => taken)
    for (const calls of searches.values()) expect([3, 5]).toContain(calls.length)
    expect(findRandomPanorama.mock.calls.length).toBeGreaterThanOrEqual(5)
    expect(game.currentRound.location).toEqual({ panoId: 'new', lat: 9, lng: 9 })
  })
  test('opening it again the same day shows the result, with no second go', async () => {
    store({ ...places, soloResults: { me: played(today, 10000) } })
    await game.startDaily('daily')
    expect(game).toMatchObject({ phase: 'summary', totalScore: 10000 })
    expect(game.rounds).toHaveLength(5)
  })
  test('another device carries on with the round, its clock still running', async () => {
    const roundStartedAt = Date.now() - 60_000
    store({ ...places, soloResults: { me: { [code]: { day: today, startedAt: 1, total: 4000, roundStartedAt, rounds: [{ lat: 1, lng: 1, distanceKm: 400, score: 4000 }] } } } })
    await game.startDaily('daily')
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 1, totalScore: 4000 })
    expect(game.currentRound).toMatchObject({ location: PLACES[1], startedAt: roundStartedAt })
  })
  test('exiting stops the clock, and any device carries on from there', async () => {
    const roundStartedAt = Date.now() - 60_000
    const paused = () => mine().pausedAfter
    store({ ...places, soloResults: { me: { [code]: { day: today, startedAt: 1, total: 0, roundStartedAt } } } })
    await game.startDaily('daily')
    expect(game.exitQuestion).toMatch(/clock stops/)
    game.reset()
    await vi.waitFor(() => expect(paused()).toBeGreaterThanOrEqual(60_000))
    expect(paused()).toBeLessThan(62_000)
    expect(mine().roundStartedAt).toBeUndefined()
    const before = paused()
    await new Promise((r) => setTimeout(r, 300))
    open() // another device
    await game.startDaily('daily')
    expect(game.phase).toBe('playing')
    expect(Math.abs(Date.now() - game.currentRound.startedAt - before)).toBeLessThan(250)
    await vi.waitFor(() => expect(mine().roundStartedAt).toBe(game.currentRound.startedAt))
    expect(paused()).toBeUndefined()
  })
  test('carrying on right after exiting waits for the pause to be saved', async () => {
    await game.startDaily('daily')
    game.reset()
    await game.startDaily('daily')
    expect(game.phase).toBe('playing')
    await vi.waitFor(() => expect(mine().roundStartedAt).toBe(game.currentRound.startedAt))
    expect(mine().pausedAfter).toBeUndefined()
  })
  test("exiting on a device that's behind leaves the round being played elsewhere alone", async () => {
    await game.startDaily('daily')
    const elsewhere = { day: today, startedAt: 1, total: 4000, roundStartedAt: 123, rounds: [{ lat: 1, lng: 1, distanceKm: 400, score: 4000 }] }
    store({ ...places, soloResults: { me: { [code]: elsewhere } } })
    game.reset()
    await new Promise((r) => setTimeout(r, 100))
    expect(mine()).toEqual(elsewhere)
  })
  test('left between rounds: back to the last result', async () => {
    store({ ...places, soloResults: { me: { [code]: { day: today, startedAt: 1, total: 0, rounds: [{ timedOut: true, score: 0 }] } } } })
    await game.startDaily('daily')
    expect(game).toMatchObject({ phase: 'result', currentIndex: 0 })
    expect(game.currentRound).toMatchObject({ guess: null, score: 0 })
  })
  test("a reload never starts one you haven't", async () => {
    expect(await game.startDaily('daily', { resume: true })).toBe(false)
    expect(game.phase).toBe('menu')
    expect(mine()).toBeUndefined()
  })
  test("the first player of the day finds the places, and tomorrow's are found ahead for every track", async () => {
    store({})
    await game.startDaily('tortoise')
    const saved = (day, id) => db().soloDaily[dailyCode(day, id)]
    expect(saved(today, 'tortoise')).toMatchObject({ createdBy: 'me', opensAt: dayStarts(today), ready: true })
    expect(saved(today, 'tortoise').locations).toHaveLength(3)
    expect(saved(today, 'daily')).toBeUndefined()
    const tomorrow = nextDay(today)
    await vi.waitFor(() => expect(TRACK_IDS.map((id) => saved(tomorrow, id)?.locations.length)).toEqual([5, 5, 3]))
    expect(saved(tomorrow, 'hare')).toMatchObject({ opensAt: dayStarts(tomorrow), ready: true })
  })
  test("a new day leaves out the countries of the track's days before", async () => {
    serveOutlines()
    const kenya = { panoId: 'K', lat: 0, lng: 37.5 }
    store({ soloDaily: { [dailyCode(previousDay(today))]: { locations: Array(5).fill(kenya) } } })
    await game.startDaily('daily')
    const searches = findRandomPanorama.mock.calls.filter(([, , { recent, rounds }]) => rounds === 5 && recent.length === 5 && recent.every((name) => name === 'Kenya'))
    expect(searches).toHaveLength(5)
  })
  test('needs a sign-in', async () => {
    currentUser.value = null
    expect(await game.startDaily('daily')).toBe(false)
    expect(game).toMatchObject({ phase: 'menu', error: 'Sign in with Google to play your daily.' })
  })
  test("a start the database refuses isn't played", async () => {
    sessionStorage.setItem('test:refuse-writes', 'yes')
    expect(await game.startDaily('daily')).toBe(false)
    expect(game.phase).toBe('menu')
    expect(game.error).toMatch(/Couldn't start your daily/)
  })
  test('a refused save after leaving opens nothing', async () => {
    await game.startDaily('daily')
    sessionStorage.setItem('test:refuse-writes', 'yes')
    await game.submitGuess(null)
    game.reset()
    await new Promise((r) => setTimeout(r, 100))
    expect(game).toMatchObject({ phase: 'menu', daily: '', error: '' })
  })
  test('leaving goes back to the settings you had, and says you can carry on', async () => {
    const before = { ...game.settings, region: 'usa' }
    game.settings = before
    await game.startDaily('daily')
    expect(game.exitQuestion).toMatch(/carry on/)
    game.reset()
    expect(game).toMatchObject({ phase: 'menu', daily: '' })
    expect(game.settings).toEqual(before)
    expect(game.exitQuestion).not.toMatch(/daily/)
    expect(mine()).toBeDefined()
  })
})
