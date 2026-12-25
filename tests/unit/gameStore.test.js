// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { useGameStore } from '../../src/stores/game'
import { findRandomPanorama } from '../../src/lib/randomPanorama'
import { recordFinish, recordGame, recordRound, resumeRecord } from '../../src/lib/playerGames'
import { count, countGame, countPick, countRound } from '../../src/lib/usage'
import { pausedGames } from '../../src/lib/savedGames'
import { rememberCountry } from '../../src/lib/recentCountries'
import { loadFamousPlaces } from '../../src/lib/famous'
import { countryAt } from '../../src/lib/pickAreas'
import { serveOutlines } from '../support/outlines'

vi.mock('../../src/lib/randomPanorama')
vi.mock('../../src/lib/playerGames')
vi.mock('../../src/lib/usage')

const COLUMBUS = { panoId: 'P', lat: 40, lng: -83 }
const saved = () => Object.keys(localStorage).filter((k) => k.startsWith('pinpoint-roam:game:'))
const open = () => {
  setActivePinia(createPinia())
  return useGameStore()
}

// The outlines and landmarks load once, up front, so that no test's round is still being remembered when the next one starts.
beforeAll(async () => {
  serveOutlines()
  await Promise.all([countryAt(COLUMBUS), loadFamousPlaces()])
})

let game
beforeEach(() => {
  serveOutlines()
  localStorage.clear()
  vi.clearAllMocks()
  findRandomPanorama.mockImplementation(async () => ({ ...COLUMBUS }))
  recordGame.mockImplementation(() => ({ uid: 'me', id: 'g1' }))
  game = open()
})

test('a whole game, start to finish', async () => {
  await game.startGame({ rounds: 3 })
  expect(game).toMatchObject({ phase: 'playing', currentIndex: 0, maxScore: 15000 })
  for (const round of [1, 2, 3]) {
    await game.submitGuess(COLUMBUS)
    expect(game).toMatchObject({ phase: 'result', totalScore: round * 5000, isLastRound: round === 3 })
    await game.nextRound()
  }
  expect(game).toMatchObject({ phase: 'summary', bestScore: 15000 })
  expect(saved()).toEqual([])
  expect(findRandomPanorama).toHaveBeenCalledTimes(4) // one a round, and one ready for "Play again"
  expect(countGame).toHaveBeenCalledTimes(1)
  expect(countRound).toHaveBeenCalledTimes(3)
  expect(countPick).toHaveBeenCalledTimes(3)
  expect(recordRound.mock.calls).toEqual([[1, 5000], [2, 10000], [3, 15000]])
  expect(count).toHaveBeenCalledWith({ finished: 1 })
  expect(recordFinish).toHaveBeenCalledTimes(1)
})

describe('guesses', () => {
  beforeEach(() => game.startGame({ rounds: 3 }))
  test('running out of time without a pin scores 0', async () => {
    await game.submitGuess(null)
    expect(game.currentRound).toMatchObject({ guess: null, distanceKm: null, score: 0 })
  })
  test('only one counts per round, even when two arrive together', async () => {
    await Promise.all([game.submitGuess(COLUMBUS), game.submitGuess(null)])
    await game.submitGuess(null)
    expect(game.totalScore).toBe(5000)
    expect(countRound).toHaveBeenCalledTimes(1)
  })
  test('one still being scored is dropped if the player leaves', async () => {
    const scoring = game.submitGuess(COLUMBUS)
    game.reset()
    await scoring
    expect(game.phase).toBe('menu')
    expect(countRound).not.toHaveBeenCalled()
  })
})

describe("when a place can't be found", () => {
  test('the game stays on the menu with the reason', async () => {
    findRandomPanorama.mockRejectedValue(new Error('No luck'))
    await game.startGame()
    expect(game).toMatchObject({ phase: 'menu', error: 'No luck', loading: false })
    expect(countGame).not.toHaveBeenCalled()
  })
  test('in a later round, trying again works', async () => {
    await game.startGame({ rounds: 3 })
    findRandomPanorama.mockRejectedValue(new Error('No luck'))
    await game.submitGuess(COLUMBUS)
    await game.nextRound() // round 2's place was found during round 1
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    expect(game).toMatchObject({ phase: 'result', currentIndex: 1, error: 'No luck' })
    findRandomPanorama.mockImplementation(async () => ({ ...COLUMBUS }))
    await game.nextRound()
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 2, error: '' })
  })
  test('"Try again" carries on with the same game', async () => {
    await game.startGame({ rounds: 3 })
    findRandomPanorama.mockRejectedValue(new Error('No luck'))
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    expect(game).toMatchObject({ phase: 'result', error: 'No luck', totalScore: 10000 })
    expect(saved()).toHaveLength(1)
    findRandomPanorama.mockImplementation(async () => ({ ...COLUMBUS }))
    await game.tryAgain()
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 2, error: '', totalScore: 10000 })
  })
  test('a "Play again" that fails keeps the finished game on screen until trying again works', async () => {
    await game.startGame({ rounds: 1, region: 'usa' })
    await game.submitGuess(COLUMBUS)
    findRandomPanorama.mockRejectedValue(new Error('No luck'))
    await game.nextRound()
    const finished = game.code
    await game.startGame()
    expect(game).toMatchObject({ phase: 'summary', error: 'No luck', totalScore: 5000, code: finished, loading: false })
    expect(game.rounds).toHaveLength(1)
    findRandomPanorama.mockImplementation(async () => ({ ...COLUMBUS }))
    await game.tryAgain()
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 0, error: '', totalScore: 0, settings: { rounds: 1, region: 'usa' } })
    expect(game.code).not.toBe(finished)
    expect(countGame).toHaveBeenCalledTimes(2)
  })
  test('leaving while it looks leaves no game behind', async () => {
    let found
    findRandomPanorama.mockReturnValue(new Promise((r) => (found = r)))
    const starting = game.startGame()
    game.reset()
    found(COLUMBUS)
    await starting
    expect(game.phase).toBe('menu')
    expect(saved()).toEqual([])
    expect(countGame).not.toHaveBeenCalled()
  })
})

describe('places are looked for ahead of time, so nobody waits', () => {
  /** Searches answer with the region they were asked for; `slow` ones never answer. */
  const somewhereIn = (region, movement) => ({ ...COLUMBUS, panoId: `${region}:${movement}` })
  const slow = () => findRandomPanorama.mockImplementation(() => new Promise(() => {}))
  beforeEach(() => {
    findRandomPanorama.mockImplementation(async (region, movement) => somewhereIn(region, movement))
  })

  test('on the start screen, for the settings showing: Start then begins at once', async () => {
    game.prepare({ region: 'usa', movement: 'move' })
    game.prepare({ region: 'usa', movement: 'move' }) // nothing new to look for
    expect(findRandomPanorama.mock.calls).toEqual([['usa', 'move', expect.anything()]])
    slow()
    await game.startGame({ region: 'usa', movement: 'move', rounds: 3 })
    expect(game).toMatchObject({ phase: 'playing', loading: false })
    expect(game.currentRound.location.panoId).toBe('usa:move')
  })
  test('other settings get a place of their own', async () => {
    game.prepare({ region: 'usa', movement: 'move' })
    game.prepare({ region: 'asia', movement: 'none' })
    await game.startGame({ region: 'asia', movement: 'none', rounds: 3 })
    expect(game.currentRound.location.panoId).toBe('asia:none')
    game.reset()
    game.prepare({ region: 'usa', movement: 'move' })
    await game.startGame({ region: 'africa', movement: 'move', rounds: 3 })
    expect(game.currentRound.location.panoId).toBe('africa:move')
  })
  test('the next round, while this one is played', async () => {
    await game.startGame({ rounds: 3 })
    expect(findRandomPanorama).toHaveBeenCalledTimes(2)
    slow()
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 1, loading: false })
  })
  test('not after the last round, until the game is over: then one for "Play again"', async () => {
    await game.startGame({ rounds: 1 })
    await game.submitGuess(COLUMBUS)
    expect(findRandomPanorama).toHaveBeenCalledTimes(1)
    await game.nextRound()
    expect(findRandomPanorama).toHaveBeenCalledTimes(2)
    slow()
    await game.startGame()
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 0, totalScore: 0 })
  })
  test('each place is used once', async () => {
    let n = 0
    findRandomPanorama.mockImplementation(async () => ({ ...COLUMBUS, panoId: `P${++n}` }))
    game.prepare({ region: 'world', movement: 'move' })
    await game.startGame({ rounds: 3 })
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    expect(game.rounds.map((r) => r.location.panoId)).toEqual(['P1', 'P2', 'P3'])
  })
  describe('no country twice in one game', () => {
    const inCountry = (country) => async () => ({ ...COLUMBUS, country })
    const taken = () => [...findRandomPanorama.mock.calls.at(-1)[2].taken]

    test('each search leaves out the countries played so far', async () => {
      findRandomPanorama.mockImplementationOnce(inCountry('Peru')).mockImplementation(inCountry('Japan'))
      await game.startGame({ rounds: 3 })
      expect(taken()).toEqual(['Peru'])
      await game.submitGuess(COLUMBUS)
      await game.nextRound()
      expect(taken()).toEqual(['Peru', 'Japan'])
    })
    test('"Play again" leaves out the last rounds instead', async () => {
      findRandomPanorama.mockImplementation(inCountry('Peru'))
      await game.startGame({ rounds: 1 })
      await game.submitGuess(COLUMBUS)
      await game.nextRound()
      expect(taken()).toEqual([])
      expect(findRandomPanorama.mock.calls.at(-1)[2]).toMatchObject({ recent: ['Peru'], rounds: 1 })
    })
    test('a place found on the start screen is not used once another game has been to its country', async () => {
      findRandomPanorama.mockImplementation(inCountry('Peru'))
      game.prepare({ region: 'world', movement: 'move' })
      await Promise.resolve()
      await rememberCountry({ country: 'Peru' }, 'world') // a challenge, say
      findRandomPanorama.mockImplementation(inCountry('Japan'))
      await game.startGame({ rounds: 3 })
      expect(game.currentRound.location.country).toBe('Japan')
    })
    test('a place found on the start screen is not used in a game that has been to its country', async () => {
      findRandomPanorama.mockImplementation(inCountry('Peru'))
      await game.startGame({ rounds: 3 })
      const code = game.code
      const later = open()
      later.prepare({ region: 'world', movement: 'move' })
      findRandomPanorama.mockImplementation(inCountry('Japan'))
      later.resumeGame(code)
      await later.submitGuess(COLUMBUS)
      await later.nextRound()
      expect(later.rounds.map((r) => r.location.country)).toEqual(['Peru', 'Japan'])
    })
  })
  test('a search ahead that fails is made again when the place is needed', async () => {
    findRandomPanorama.mockRejectedValueOnce(new Error('No luck'))
    game.prepare({ region: 'world', movement: 'move' })
    await game.startGame({ rounds: 3 })
    expect(game).toMatchObject({ phase: 'playing', error: '' })
  })
  test('after a reload too', async () => {
    await game.startGame({ rounds: 3 })
    const code = game.code
    vi.clearAllMocks()
    const later = open()
    later.resumeGame(code)
    expect(findRandomPanorama).toHaveBeenCalledTimes(1)
  })
})

describe('carrying on after a reload', () => {
  test('the round, scores, start time and database record are kept', async () => {
    await game.startGame({ rounds: 3, timeLimit: 300, speed: true })
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    const before = { code: game.code, settings: game.settings, rounds: game.rounds.map(({ judging, ...r }) => ({ ...r })) }
    vi.clearAllMocks()
    const later = open()
    expect(later.resumeGame(before.code)).toBe(true)
    expect(later).toMatchObject({ ...before, phase: 'playing', currentIndex: 1 })
    expect(resumeRecord).toHaveBeenCalledWith({ uid: 'me', id: 'g1' })
    expect(recordRound).toHaveBeenCalledWith(1, 5000) // in case the reload cut it off
    expect(recordGame).not.toHaveBeenCalled()
    expect(countGame).not.toHaveBeenCalled()
  })
  test('an unknown game changes nothing', () => {
    expect(game.resumeGame('WRNG2')).toBe(false)
    expect(game.phase).toBe('menu')
  })
})

describe('exiting pauses the game', () => {
  const MINUTE = 60_000
  beforeEach(() => vi.useFakeTimers({ now: 1_800_000_000_000, toFake: ['Date'] }))
  afterEach(() => vi.useRealTimers())
  const letTimePass = (ms) => vi.setSystemTime(Date.now() + ms)

  test('mid-round: the clock stops, and carries on from there', async () => {
    await game.startGame({ rounds: 3, timeLimit: 300 })
    const { code } = game
    const { location } = game.currentRound
    letTimePass(MINUTE)
    expect(game.exitQuestion).toMatch(/clock stops/)
    game.reset()
    expect(game).toMatchObject({ phase: 'menu', rounds: [] })
    expect(pausedGames()).toEqual([expect.objectContaining({ code, pausedAfter: MINUTE })])
    letTimePass(24 * 60 * MINUTE)
    expect(game.resumeGame(code)).toBe(true)
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 0 })
    expect(game.currentRound).toMatchObject({ location, startedAt: Date.now() - MINUTE })
    expect(pausedGames()).toEqual([]) // under way again, so a reload doesn't stop the clock
    letTimePass(MINUTE)
    const later = open()
    later.resumeGame(code)
    expect(Date.now() - later.currentRound.startedAt).toBe(2 * MINUTE)
  })
  test('pausing twice adds up only the time played', async () => {
    await game.startGame({ rounds: 3, timeLimit: 300 })
    const { code } = game
    for (const total of [1, 2]) {
      letTimePass(MINUTE)
      game.reset()
      expect(pausedGames()[0].pausedAfter).toBe(total * MINUTE)
      letTimePass(10 * MINUTE)
      game.resumeGame(code)
    }
  })
  test('between rounds: back to the last result', async () => {
    await game.startGame({ rounds: 3 })
    await game.submitGuess(COLUMBUS)
    const { code } = game
    game.reset()
    expect(pausedGames()).toHaveLength(1)
    game.resumeGame(code)
    expect(game).toMatchObject({ phase: 'result', totalScore: 5000 })
  })
  test('a finished game is not kept', async () => {
    await game.startGame({ rounds: 1 })
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    game.reset()
    expect(saved()).toEqual([])
  })
})

describe('the best score on this device', () => {
  const play = async (options) => {
    await game.startGame({ rounds: 1, ...options })
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
  }
  test('is kept apart for games that score differently', async () => {
    await play({})
    expect(game.bestScore).toBe(5000)
    for (const other of [{ rounds: 3 }, { region: 'usa' }, { movement: 'none' }, { timeLimit: 60, speed: true }]) {
      await game.startGame({ region: 'world', movement: 'move', timeLimit: 0, speed: false, rounds: 1, ...other })
      expect(game.bestScore).toBe(0)
    }
  })
  test('is kept apart for each time limit, which changes the points, except 5 minutes, in every region', async () => {
    await play({ region: 'world', timeLimit: 300 })
    await play({ region: 'usa', timeLimit: 300 })
    const best = async (options) => { await game.startGame({ rounds: 1, ...options }); return game.bestScore }
    expect(await best({ region: 'world', timeLimit: 60 })).toBe(0)
    expect(game.settings.scoring).toBe(8)
    expect(await best({ region: 'world', timeLimit: 300 })).toBe(5000)
    expect(await best({ region: 'usa', timeLimit: 300 })).toBe(5000)
    expect(await best({ region: 'usa', timeLimit: 60 })).toBe(0)
  })
  test('speed games from before scoring 7 lost more to time, so their best is kept apart', async () => {
    localStorage.setItem('pinpoint-roam:best', JSON.stringify({ 'world:1:move:4:speed': 4000 }))
    game = open()
    await game.startGame({ region: 'world', movement: 'move', timeLimit: 60, speed: true, rounds: 1 })
    expect(game.bestScore).toBe(0)
  })
  test('is remembered, and a worse game leaves it alone', async () => {
    await play({})
    await game.startGame({ rounds: 1 })
    await game.submitGuess(null)
    await game.nextRound()
    expect(JSON.parse(localStorage.getItem('pinpoint-roam:best'))).toEqual({ 'world:1:move:4': 5000 })
    game = open()
    await game.startGame({ rounds: 1 })
    expect(game.bestScore).toBe(5000)
  })
})

describe('famous places', () => {
  const landmark = (n) => ({ ...COLUMBUS, panoId: `P${n}`, heading: 90, pitch: 10, place: `place-${n}` })
  test('a game never comes back to a place it has already been to', async () => {
    let n = 0
    findRandomPanorama.mockImplementation(async () => landmark(++n))
    await game.startGame({ region: 'famous', movement: 'none', rounds: 3 })
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    const avoided = findRandomPanorama.mock.calls.map(([region, , options]) => [region, options?.avoid])
    expect(avoided).toEqual([['famous', []], ['famous', ['place-1']], ['famous', ['place-1', 'place-2']]])
  })
  test('one found on the start screen is not used once another game has been to its country', async () => {
    findRandomPanorama.mockImplementation(async () => ({ ...landmark(1), place: 'eiffel-tower' }))
    game.prepare({ region: 'famous', movement: 'move', rounds: 3 })
    await rememberCountry({ country: 'France' }, 'world')
    findRandomPanorama.mockImplementation(async () => landmark(2))
    await game.startGame({ region: 'famous', movement: 'move', rounds: 3 })
    expect(game.currentRound.location.place).toBe('place-2')
    expect(findRandomPanorama).toHaveBeenLastCalledWith('famous', 'move', expect.objectContaining({ recent: ['France'], rounds: 3 }))
  })
  test('the next one, found during the game, shows at once without another check', async () => {
    localStorage.setItem('pinpoint-roam:recent-countries', JSON.stringify(['France']))
    findRandomPanorama.mockImplementation(async () => ({ ...landmark(1), place: 'eiffel-tower' }))
    await game.startGame({ region: 'famous', movement: 'none', rounds: 3 })
    await game.submitGuess(COLUMBUS)
    findRandomPanorama.mockClear()
    await game.nextRound()
    expect(findRandomPanorama).toHaveBeenCalledTimes(1) // only the look ahead to round 3
  })
  test('remembers the places shown in this browser', async () => {
    let n = 0
    findRandomPanorama.mockImplementation(async () => landmark(++n))
    await game.startGame({ region: 'famous', movement: 'move', rounds: 3 })
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem('pinpoint-roam:famous-seen'))).toEqual(['place-1', 'place-2']))
  })
})
