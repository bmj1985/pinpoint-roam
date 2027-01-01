// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { challengeLink, normaliseCode, useChallengeStore } from '../../src/stores/challenge'
import { watchAway } from '../../src/lib/away'
import { currentUser } from '../../src/lib/firebase'
import { findRandomPanorama } from '../../src/lib/randomPanorama'
import { replace, route } from '../../src/lib/route'
import { dailyCode, dayIn, previousDay } from '../../src/lib/daily'
import { recentCountries, rememberCountry } from '../../src/lib/recentCountries'
import { serveOutlines } from '../support/outlines'

vi.mock('firebase/database', () => import('../support/database.js'))
vi.mock('../../src/lib/firebase', () => import('../support/firebase.js'))
vi.mock('../../src/lib/randomPanorama')
vi.mock('../../src/lib/usage', async (original) => ({ ...(await original()), count: vi.fn() }))

const HOUR = 3_600_000
const ME = { uid: 'me', name: 'Test Player', photoURL: '' }
const PLACE = { panoId: 'P', lat: 40, lng: -83 }
const settings = { rounds: 2, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 5 }
const done = (name, total, finishedAt) => ({ name, startedAt: finishedAt - 5, finishedAt, total, rounds: [{ score: total }, { score: 0 }] })

const database = () => JSON.parse(sessionStorage.getItem('test:database')).data
const mine = () => database().challenges.GAME2.results.me
function store(challenge) {
  sessionStorage.setItem('test:database', JSON.stringify({
    data: { challenges: { GAME2: { createdBy: 'ana', closesAt: Date.now() + HOUR, settings, locations: [PLACE, PLACE], ...challenge } } }, log: [],
  }))
}

let ch
beforeEach(() => {
  serveOutlines()
  sessionStorage.clear()
  localStorage.clear()
  vi.clearAllMocks()
  history.replaceState(null, '', '/challenge')
  replace('/challenge')
  currentUser.value = ME
  store()
  findRandomPanorama.mockImplementation(async () => ({ ...PLACE, description: 'Ohio' }))
  setActivePinia(createPinia())
  ch = useChallengeStore()
  return () => ch.$dispose()
})

test('codes are tidied up as typed, and links carry them', () => {
  expect(normaliseCode(' ab-c d2 ')).toBe('ABCD2')
  expect(normaliseCode(undefined)).toBe('')
  expect(challengeLink('GAME2')).toBe(`${location.origin}/c/GAME2`)
})

describe('finding places ahead for a new challenge', () => {
  const wanted = { rounds: 3, region: 'world', movement: 'move', timeLimit: 300, speed: false, windowHours: 24 }
  let n
  beforeEach(() => {
    n = 0
    findRandomPanorama.mockImplementation(async () => ({ panoId: `P${++n}`, lat: n, lng: n }))
  })
  const saved = () => ch.locations.map((l) => l.panoId)

  test('it uses the ones found while the form was open, and looks for no more', async () => {
    ch.prepare(wanted)
    expect(findRandomPanorama).toHaveBeenCalledTimes(3)
    await ch.create(wanted)
    expect(saved()).toEqual(['P1', 'P2', 'P3'])
    expect(findRandomPanorama).toHaveBeenCalledTimes(3)
  })
  test('more rounds only look for the ones missing, and fewer start again, as those found could all be small countries', async () => {
    ch.prepare(wanted)
    ch.prepare({ ...wanted, rounds: 5 })
    expect(findRandomPanorama).toHaveBeenCalledTimes(5)
    await ch.create(wanted)
    expect(saved()).toEqual(['P6', 'P7', 'P8'])
    expect(findRandomPanorama).toHaveBeenLastCalledWith('world', 'move', expect.objectContaining({ rounds: 3 }))
  })
  test("your last rounds' countries are left out, and places found before the latest round aren't used", async () => {
    ch.prepare(wanted)
    await rememberCountry({ country: 'Peru' }, 'world')
    await ch.create(wanted)
    expect(saved()).toEqual(['P4', 'P5', 'P6'])
    expect(findRandomPanorama).toHaveBeenLastCalledWith('world', 'move', expect.objectContaining({ recent: ['Peru'] }))
  })
  test('places for another region or movement are never used', async () => {
    ch.prepare(wanted)
    await ch.create({ ...wanted, region: 'europe' })
    expect(saved()).toEqual(['P4', 'P5', 'P6'])
    expect(findRandomPanorama).toHaveBeenLastCalledWith('europe', 'move', expect.anything())
  })
  test('each place is used in one challenge only', async () => {
    ch.prepare(wanted)
    await ch.create(wanted)
    await ch.create(wanted)
    expect(saved()).toEqual(['P4', 'P5', 'P6'])
  })
  test('one that failed is looked for again', async () => {
    findRandomPanorama.mockRejectedValueOnce(new Error('offline'))
    ch.prepare(wanted)
    await ch.create(wanted)
    expect(ch.error).toBe('')
    expect(saved()).toHaveLength(3)
    expect(new Set(saved()).size).toBe(3)
  })
  test('all the searches for a challenge share its countries, those made ahead too, and the next starts afresh', async () => {
    const lists = () => findRandomPanorama.mock.calls.map(([, , { taken }]) => taken)
    findRandomPanorama.mockRejectedValueOnce(new Error('offline'))
    ch.prepare(wanted)
    await ch.create({ ...wanted, rounds: 5 })
    const first = lists()
    expect(first.length).toBeGreaterThan(5)
    expect(new Set(first).size).toBe(1)
    await ch.create(wanted)
    expect(lists().at(-1)).not.toBe(first[0])
  })
  test('a long one is looked for ten places at a time, and only the first ten ahead', async () => {
    let [now, most] = [0, 0]
    findRandomPanorama.mockImplementation(async () => {
      most = Math.max(most, ++now)
      await new Promise((resolve) => setTimeout(resolve))
      now--
      return { panoId: `P${++n}`, lat: 1, lng: 1 }
    })
    ch.prepare({ ...wanted, rounds: 115 })
    expect(findRandomPanorama).toHaveBeenCalledTimes(10)
    await ch.create({ ...wanted, rounds: 115 })
    expect(new Set(saved()).size).toBe(115)
    expect(most).toBe(10)
  })
  test('it never stays open for more than 7 days, however long it could take', async () => {
    await ch.create({ ...wanted, rounds: 100, timeLimit: 10800 })
    expect(Math.round((ch.closesAt - Date.now()) / HOUR)).toBe(168)
  })
  test('famous places come from the list, with no search', async () => {
    ch.prepare({ ...wanted, region: 'famous' })
    await ch.create({ ...wanted, region: 'famous' })
    expect(ch.locations.every((l) => l.place)).toBe(true)
    expect(findRandomPanorama).not.toHaveBeenCalled()
  })
})

describe('playing a challenge', () => {
  test('a long one saves how many rounds are done, for the database to check', async () => {
    store({ settings: { ...settings, rounds: 11 }, locations: Array(11).fill(PLACE) })
    await ch.open('GAME2')
    await ch.start()
    expect(mine().played).toBeUndefined()
    for (let i = 1; i <= 2; i++) {
      await ch.submitGuess(null)
      expect(mine().played).toBe(i)
      await ch.nextRound()
    }
  })
  test('from the intro to the standings', async () => {
    await ch.open('game2')
    expect(ch).toMatchObject({ view: 'intro', code: 'GAME2', roundIndex: 0, maxScore: 10000 })
    expect(location.pathname).toBe('/c/GAME2')
    await ch.start()
    expect(ch.view).toBe('playing')
    await ch.submitGuess({ lat: 40, lng: -83 })
    expect(ch).toMatchObject({ view: 'round-result', allRoundsPlayed: false })
    await ch.nextRound()
    expect(ch.view).toBe('playing')
    await ch.submitGuess(null)
    expect(ch.allRoundsPlayed).toBe(true)
    await ch.nextRound()
    expect(ch).toMatchObject({ view: 'standings', finished: true })
    expect(mine()).toMatchObject({ name: 'Test Player', total: 5000, rounds: { 0: { score: 5000, lat: 40, lng: -83 }, 1: { timedOut: true, score: 0 } } })
    expect(mine().roundStartedAt).toBeUndefined()
  })
  test('the clock of a round under a minute starts after a countdown', async () => {
    store({ settings: { ...settings, timeLimit: 10 } })
    await ch.open('GAME2')
    const wait = () => mine().roundStartedAt - ch.serverNow()
    await ch.start()
    expect(wait()).toBeGreaterThan(2000)
    await ch.submitGuess(null)
    await ch.nextRound()
    expect(wait()).toBeGreaterThan(2000)
  })
  test('each round saves its start, its guess and any time away, apart from the results others can read', async () => {
    const checks = () => database().checks?.GAME2.me
    await ch.open('GAME2')
    await ch.start()
    await vi.waitFor(() => expect(checks()[0].startedAt).toBeGreaterThan(0))
    const stop = watchAway('me/GAME2/0')
    stop() // left the round
    await ch.submitGuess({ lat: 40, lng: -83 })
    await vi.waitFor(() => expect(checks()[0]).toMatchObject({ guessedAt: expect.any(Number), away: 1, awaySeconds: 0 }))
    await ch.nextRound()
    await vi.waitFor(() => expect(checks()[1].startedAt).toBeGreaterThan(0))
    await ch.submitGuess(null)
    await vi.waitFor(() => expect(checks()[1]).toMatchObject({ guessedAt: expect.any(Number), away: 0 }))
    expect(JSON.stringify(mine())).not.toMatch(/away|guessedAt/)
  })
  test('the game goes on if those are refused', async () => {
    sessionStorage.setItem('test:refuse-checks', 'yes')
    await ch.open('GAME2')
    await ch.start()
    await ch.submitGuess({ lat: 40, lng: -83 })
    expect(ch).toMatchObject({ view: 'round-result', error: '' })
    await new Promise((r) => setTimeout(r, 50))
    expect(database().checks).toBeUndefined()
  })
  test('starting saves the device type with the player', async () => {
    await ch.open('GAME2')
    await ch.start()
    expect(mine().device).toBe('wide')
  })
  test('starting puts the challenge on your own list, so you can find it again', async () => {
    await ch.open('GAME2')
    await ch.start()
    await vi.waitFor(() => expect(database().myChallenges).toEqual({ me: { GAME2: ch.closesAt } }))
  })
  test('creating one puts it on your list too', async () => {
    await ch.create({ name: '', ...settings, windowHours: 24 })
    await vi.waitFor(() => expect(database().myChallenges).toEqual({ me: { [ch.code]: ch.closesAt } }))
  })
  test('opening one you played before there were lists adds it', async () => {
    store({ results: { me: done('Test Player', 4000, 9) } })
    await ch.open('GAME2')
    await vi.waitFor(() => expect(database().myChallenges).toEqual({ me: { GAME2: ch.closesAt } }))
  })
  test('carrying on keeps the device the game started on', async () => {
    store({ results: { me: { name: 'Test Player', startedAt: 1, total: 4000, device: 'phone', rounds: [{ score: 4000 }] } } })
    await ch.open('GAME2')
    await ch.start()
    expect(mine().device).toBe('phone')
  })
  test('only one guess counts per round', async () => {
    await ch.open('GAME2')
    await ch.start()
    await Promise.all([ch.submitGuess({ lat: 40, lng: -83 }), ch.submitGuess({ lat: 0, lng: 0 })])
    await ch.submitGuess(null)
    expect(Object.keys(mine().rounds)).toEqual(['0'])
  })
  test('carrying on keeps what was played', async () => {
    store({ results: { me: { name: 'Test Player', startedAt: 1, total: 4000, rounds: [{ score: 4000 }] } } })
    await ch.open('GAME2')
    expect(ch.view).toBe('round-result')
    await ch.start()
    expect(ch).toMatchObject({ view: 'playing', roundIndex: 1 })
    expect(mine()).toMatchObject({ total: 4000, startedAt: 1 })
  })
  test('a guess the database refuses says why', async () => {
    await ch.open('GAME2')
    await ch.start()
    sessionStorage.setItem('test:refuse-writes', 'yes')
    await ch.submitGuess(null)
    expect(ch).toMatchObject({ view: 'playing', error: 'PERMISSION_DENIED: Permission denied' })
    ch.now = Date.now() + 2 * HOUR
    await ch.nextRound()
    expect(ch.error).toBe('This challenge has closed.')
  })
})

describe('the leaderboard', () => {
  test('is sorted by score, with a colour each, and says who is still playing', async () => {
    store({ results: { ana: done('Ana', 3000, 10), ben: done('Ben', 9000, 20), me: done('Test Player', 5000, 30), cat: { name: 'Cat', startedAt: 1, total: 100 } } })
    await ch.open('GAME2')
    expect(ch.view).toBe('standings')
    expect(ch.standings.map((p) => [p.name, p.total])).toEqual([['Ben', 9000], ['Test Player', 5000], ['Ana', 3000]])
    expect(new Set(ch.standings.map((p) => p.color)).size).toBe(3)
    expect(ch.stillPlaying.map((p) => p.name)).toEqual(['Cat'])
  })
  test('someone who played every round counts, even if they never opened the leaderboard', async () => {
    const dan = { name: 'Dan', startedAt: 2, total: 7000, rounds: [{ score: 7000 }, { score: 0 }] }
    const eve = { name: 'Eve', startedAt: 3, total: 9500, rounds: [{ score: 9500 }], roundStartedAt: 5 }
    store({ results: { ana: done('Ana', 3000, 10), me: done('Test Player', 5000, 30), dan, eve } })
    await ch.open('GAME2')
    expect(ch.standings.map((p) => [p.name, p.total])).toEqual([['Dan', 7000], ['Test Player', 5000], ['Ana', 3000]])
    expect(new Set(ch.standings.map((p) => p.color)).size).toBe(3)
    expect(ch.stillPlaying.map((p) => p.name)).toEqual(['Eve'])
    expect(ch.players.find((p) => p.name === 'Dan').finished).toBe(true)
  })
  test('your own last round still shows before the leaderboard', async () => {
    store({ results: { me: { name: 'Test Player', startedAt: 1, total: 4000, rounds: [{ score: 4000 }, { score: 0 }] } } })
    await ch.open('GAME2')
    expect(ch).toMatchObject({ view: 'round-result', allRoundsPlayed: true, finished: false })
    expect(ch.standings.map((p) => p.name)).toEqual(['Test Player'])
  })
  test('equal totals go to the shorter distance', async () => {
    const near = { ...done('Near', 5000, 30), rounds: [{ score: 5000, distanceKm: 0.05 }] }
    const far = { ...done('Far', 5000, 10), rounds: [{ score: 5000, distanceKm: 0.15 }] }
    store({ results: { far, near } })
    await ch.open('GAME2')
    expect(ch.standings.map((p) => p.name)).toEqual(['Near', 'Far'])
  })
  test('before you finish, others show without their scores', async () => {
    store({ results: { ana: done('Ana', 3000, 10) } })
    await ch.open('GAME2')
    expect(ch.view).toBe('intro')
    expect(ch.players).toEqual([{ id: 'ana', name: 'Ana', photoURL: undefined, finished: true }])
  })
  test('a closed challenge goes straight there', async () => {
    store({ closesAt: Date.now() - 1 })
    await ch.open('GAME2')
    expect(ch).toMatchObject({ closed: true, view: 'standings' })
  })
  test('the first challenges, saved without a Movement setting, let you move', async () => {
    store({ settings: { rounds: 2, timeLimit: 0, region: 'world' } })
    await ch.open('GAME2')
    expect(ch.settings.movement).toBe('move')
  })
})

describe('opening', () => {
  test.each([['AB', 'Challenge codes are 5 characters.'], ['WRNG2', "There's no challenge with the code WRNG2."]])('%s fails: %s', async (code, message) => {
    await ch.open(code)
    expect(ch).toMatchObject({ error: message, active: false, busy: '' })
  })
  test('waits for a sign-in, then goes on by itself', async () => {
    currentUser.value = null
    replace('/c/GAME2')
    await ch.open('GAME2')
    expect(ch).toMatchObject({ pendingCode: 'GAME2', error: 'Sign in with Google to open challenge GAME2.' })
    expect(location.pathname).toBe('/c/GAME2')
    currentUser.value = ME
    await vi.waitFor(() => expect(ch.active).toBe(true))
    expect(ch).toMatchObject({ pendingCode: '', error: '' })
    currentUser.value = null // signing out leaves the challenge
    await vi.waitFor(() => expect(ch.active).toBe(false))
    expect(route.value.page).toBe('challenges')
  })
  test('one that loads after you have left stays closed', async () => {
    const opening = ch.open('GAME2')
    ch.unload()
    await opening
    expect(ch.active).toBe(false)
  })
})

describe('creating', () => {
  const options = { name: '  Friday  Night ', rounds: 3, timeLimit: 300, speed: true, region: 'usa', movement: 'none', windowHours: 48 }
  const created = () => database().challenges[ch.code]
  test('saves the name, the settings and every place, then shows the link', async () => {
    await ch.create(options)
    expect(ch.view).toBe('created')
    expect(location.pathname).toBe(`/c/${ch.code}`)
    expect(created()).toMatchObject({
      name: 'Friday Night', createdBy: 'me', settings: { rounds: 3, timeLimit: 300, speed: true, region: 'usa', movement: 'none', scoring: 14 }, locations: [PLACE, PLACE, PLACE],
    })
    expect(created().locations[0]).not.toHaveProperty('description') // it would give the place away
    expect(created().closesAt).toBeCloseTo(Date.now() + 48 * HOUR, -4)
    ch.dismissCreated()
    expect(ch.view).toBe('intro')
  })
  test('famous places: every round a different landmark, facing it, with no search', async () => {
    await ch.create({ ...options, rounds: 5, region: 'famous' })
    const { locations } = created()
    expect(findRandomPanorama).not.toHaveBeenCalled()
    expect(new Set(locations.map((l) => l.place)).size).toBe(5)
    for (const l of locations) expect(Object.keys(l).sort()).toEqual(['heading', 'lat', 'lng', 'panoId', 'pitch', 'place'])
  })
  test('without a name, none is saved', async () => {
    await ch.create({ ...options, name: '   ' })
    expect(created()).not.toHaveProperty('name')
  })
  test.each([[999, 168], [0, 24], [-3, 1]])('open for %d hours becomes %d', async (asked, hours) => {
    await ch.create({ ...options, windowHours: asked })
    expect(created().closesAt).toBeCloseTo(Date.now() + hours * HOUR, -4)
  })
  test('stays open at least as long as one person takes to play every round', async () => {
    await ch.create({ ...options, rounds: 5, timeLimit: 5400, windowHours: 1 }) // 5 × 90 minutes
    expect(created().closesAt).toBeCloseTo(Date.now() + 7.5 * HOUR, -4)
  })
  test('a code already in use is left alone', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0) // the first code drawn is AAAAA
    await ch.create(options)
    expect(ch.code).toBe('AAAAA')
    await ch.create({ ...options, name: 'Second' }) // only ever draws AAAAA
    expect(ch.error).toBe('Could not save the challenge. Please try again.')
    expect(database().challenges.AAAAA.name).toBe('Friday Night')
    random.mockRestore()
  })
  test('link-only unless its creator lists it for everyone', async () => {
    await ch.create(options)
    expect(created()).not.toHaveProperty('listed')
    await new Promise((r) => setTimeout(r, 50))
    expect(database().listedChallenges).toBeUndefined()
  })
  test('one listed for everyone says so, and goes on the list everyone can read', async () => {
    await ch.create({ ...options, listed: true })
    expect(created().listed).toBe(true)
    await vi.waitFor(() => expect(database().listedChallenges).toEqual({ [ch.code]: ch.closesAt }))
  })
  test("one whose listing didn't get through is listed when its creator opens it again, and by nobody else", async () => {
    store({ listed: true })
    await ch.open('GAME2') // ana's
    await new Promise((r) => setTimeout(r, 50))
    expect(database().listedChallenges).toBeUndefined()
    ch.unload()
    store({ listed: true, createdBy: 'me' })
    await ch.open('GAME2')
    await vi.waitFor(() => expect(database().listedChallenges).toEqual({ GAME2: ch.closesAt }))
  })
  test("says so when places can't be found", async () => {
    findRandomPanorama.mockRejectedValue(new Error('No luck'))
    await ch.create(options)
    expect(ch).toMatchObject({ error: 'No luck', active: false, busy: '' })
  })
})

describe("the daily leaves out the countries of the days before", () => {
  const today = dayIn()
  const KENYA = { panoId: 'K', lat: 0, lng: 37.5 }
  const BRAZIL = { panoId: 'B', lat: -10, lng: -52 }
  const asked = () => findRandomPanorama.mock.calls.map(([, , options]) => options)
  beforeEach(() => serveOutlines())

  test("today's goes by yesterday's places and tomorrow's by today's, on the same track, and never by what you played", async () => {
    await rememberCountry({ country: 'Peru' }, 'world')
    sessionStorage.setItem('test:database', JSON.stringify({
      data: { challenges: { [dailyCode(previousDay(today))]: { locations: Array(5).fill(KENYA) }, [dailyCode(previousDay(today), 'hare')]: { locations: Array(5).fill(PLACE) } } }, log: [],
    }))
    findRandomPanorama.mockImplementation(async () => ({ ...BRAZIL }))
    await ch.openDaily()
    expect(ch.error).toBe('')
    expect(asked().slice(0, 5).map((o) => [new Set(o.recent), o.rounds])).toEqual(Array(5).fill([new Set(['Kenya']), 5]))
    await vi.waitFor(() => expect(asked()).toHaveLength(18)) // today's, then tomorrow's on every track
    const [daily, hare, tortoise] = [asked().slice(5, 10), asked().slice(10, 15), asked().slice(15)]
    for (const o of daily) expect(new Set(o.recent)).toEqual(new Set(['Brazil']))
    for (const o of hare) expect(o.recent).toEqual([]) // it had none today
    for (const o of tortoise) expect(o).toMatchObject({ recent: [], rounds: 3 })
  })
})

test("a round's country is remembered once it's guessed, not before", async () => {
  serveOutlines()
  await ch.open('GAME2')
  await ch.start()
  await vi.waitFor(() => expect(ch.view).toBe('playing'))
  expect(recentCountries()).toEqual([])
  await ch.submitGuess(PLACE)
  await vi.waitFor(() => expect(recentCountries()).toEqual(['United States of America']))
})
