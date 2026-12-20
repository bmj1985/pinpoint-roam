// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useGameStore } from '../../src/stores/game'
import { findRandomPanorama } from '../../src/lib/randomPanorama'
import { recordFinish, recordGame, recordRound, resumeRecord } from '../../src/lib/playerGames'
import { count, countGame, countRound } from '../../src/lib/usage'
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
  expect(findRandomPanorama).toHaveBeenCalledTimes(3) // none fetched for nothing
  expect(countGame).toHaveBeenCalledTimes(1)
  expect(countRound).toHaveBeenCalledTimes(3)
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
    findRandomPanorama.mockRejectedValueOnce(new Error('No luck'))
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    expect(game).toMatchObject({ phase: 'result', error: 'No luck' })
    await game.nextRound()
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 1, error: '' })
  })
  test('"Try again" carries on with the same game', async () => {
    await game.startGame({ rounds: 3 })
    findRandomPanorama.mockRejectedValue(new Error('No luck'))
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    expect(game).toMatchObject({ phase: 'result', error: 'No luck', totalScore: 5000 })
    expect(saved()).toHaveLength(1)
    findRandomPanorama.mockImplementation(async () => ({ ...COLUMBUS }))
    await game.tryAgain()
    expect(game).toMatchObject({ phase: 'playing', currentIndex: 1, error: '', totalScore: 5000 })
  })
  test('a "Play again" that fails keeps the finished game on screen until trying again works', async () => {
    await game.startGame({ rounds: 1, region: 'usa' })
    await game.submitGuess(COLUMBUS)
    await game.nextRound()
    const finished = game.code
    findRandomPanorama.mockRejectedValue(new Error('No luck'))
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
