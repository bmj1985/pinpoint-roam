import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { deleteGame, deleteOldGames, loadGame, pausedGames, saveGame } from '../../src/lib/savedGames'

const DAY = 86_400_000
const game = { phase: 'playing', settings: { rounds: 3 }, rounds: [{ score: 4000 }, { startedAt: 5 }], record: null }

class FakeStorage {
  items = new Map()
  get length() { return this.items.size }
  key(i) { return [...this.items.keys()][i] ?? null }
  getItem(k) { return this.items.get(k) ?? null }
  setItem(k, v) { this.items.set(k, String(v)) }
  removeItem(k) { this.items.delete(k) }
}

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000 * DAY })
  vi.stubGlobal('localStorage', new FakeStorage())
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('a saved game comes back as it was', () => {
  saveGame('AAAAA', game)
  expect(loadGame('AAAAA')).toMatchObject(game)
  expect(loadGame('BBBBB')).toBeNull()
})

test('a deleted game is gone', () => {
  saveGame('AAAAA', game)
  deleteGame('AAAAA')
  expect(loadGame('AAAAA')).toBeNull()
})

test('a game is kept for a week after it was last played', () => {
  saveGame('AAAAA', game)
  vi.advanceTimersByTime(7 * DAY - 1)
  expect(loadGame('AAAAA')).not.toBeNull()
  vi.advanceTimersByTime(1)
  expect(loadGame('AAAAA')).toBeNull()
})

test.each([
  ['finished', JSON.stringify({ ...game, phase: 'summary', savedAt: 1_000 * DAY })],
  ['without rounds', JSON.stringify({ ...game, rounds: [], savedAt: 1_000 * DAY })],
  ['damaged', '{oops'],
])("a game that's %s doesn't open", (_, stored) => {
  localStorage.setItem('pinpoint-roam:game:AAAAA', stored)
  expect(loadGame('AAAAA')).toBeNull()
})

test('the paused games, latest first, without the ones under way or too old', () => {
  saveGame('OLDER', { ...game, pausedAfter: 5 })
  vi.advanceTimersByTime(7 * DAY)
  saveGame('FIRST', { ...game, pausedAfter: 0 })
  vi.advanceTimersByTime(1)
  saveGame('SECND', { ...game, pausedAfter: 60_000 })
  saveGame('GOING', game)
  expect(pausedGames().map((g) => g.code)).toEqual(['SECND', 'FIRST'])
})

test('cleaning up removes old and damaged games, and nothing else', () => {
  saveGame('OLDER', game)
  vi.advanceTimersByTime(8 * DAY)
  saveGame('NEWER', game)
  localStorage.setItem('pinpoint-roam:game:BROKE', '{oops')
  localStorage.setItem('pinpoint-roam:best', '{"world":1}')
  deleteOldGames()
  expect([...localStorage.items.keys()].sort()).toEqual(['pinpoint-roam:best', 'pinpoint-roam:game:NEWER'])
})

test('a browser that refuses to store anything causes no errors', () => {
  const refuse = () => { throw new Error('refused') }
  vi.stubGlobal('localStorage', { get length() { return refuse() }, getItem: refuse, setItem: refuse, removeItem: refuse })
  expect(() => { saveGame('AAAAA', game); deleteGame('AAAAA'); deleteOldGames() }).not.toThrow()
  expect(pausedGames()).toEqual([])
  expect(loadGame('AAAAA')).toBeNull()
})
