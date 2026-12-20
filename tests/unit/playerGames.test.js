import { beforeEach, expect, test, vi } from 'vitest'
import { update } from 'firebase/database'
import { authReady, currentUser } from '../../src/lib/firebase'
import { recordFinish, recordGame, recordRound, resumeRecord } from '../../src/lib/playerGames'
import { deviceOf, isLiveSite } from '../../src/lib/usage'

vi.mock('firebase/database', () => ({ push: () => ({ key: 'g1' }), ref: (_, path) => path, serverTimestamp: () => 'now', update: vi.fn() }))
vi.mock('../../src/lib/firebase', async () => {
  const { ref } = await import('vue')
  return { authReady: ref(true), currentUser: ref(null), getDb: () => ({}), database: await import('firebase/database') }
})
vi.mock('../../src/lib/usage')

const settings = { region: 'world', movement: 'move', rounds: 3, timeLimit: 60, speed: true, scoring: 5 }
const settled = () => new Promise((r) => setTimeout(r))

beforeEach(() => {
  update.mockReset().mockResolvedValue()
  isLiveSite.mockReturnValue(true)
  deviceOf.mockReturnValue('phone')
  authReady.value = true
  currentUser.value = { uid: 'me', name: 'Test Player' }
})

test("a signed-in player's game is one record, without places or guesses", async () => {
  expect(recordGame(settings)).toEqual({ uid: 'me', id: 'g1' })
  recordRound(1, 4000)
  recordFinish()
  await settled()
  expect(update.mock.calls).toEqual([
    ['singlePlayer/me/g1', { name: 'Test Player', startedAt: 'now', region: 'world', movement: 'move', rounds: 3, timeLimit: 60, speed: true, device: 'phone', played: 0, points: 0 }],
    ['singlePlayer/me/g1', { played: 1, points: 4000 }],
    ['singlePlayer/me/g1', { finishedAt: 'now' }],
  ])
})

test.each([['signed out', () => (currentUser.value = null)], ['not on the live site', () => isLiveSite.mockReturnValue(false)]])('nothing is saved when %s', async (_, set) => {
  set()
  expect(recordGame(settings)).toBeNull()
  recordRound(1, 4000)
  await settled()
  expect(update).not.toHaveBeenCalled()
})

test('switching accounts mid-game leaves the record as it was', async () => {
  recordGame(settings)
  await settled()
  currentUser.value = { uid: 'ana' }
  recordRound(1, 4000)
  await settled()
  expect(update).toHaveBeenCalledTimes(1)
})

test('after a reload it waits to know who is signed in', async () => {
  currentUser.value = null
  authReady.value = false
  resumeRecord({ uid: 'me', id: 'g9' })
  recordRound(2, 5000)
  await settled()
  expect(update).not.toHaveBeenCalled()
  currentUser.value = { uid: 'me' }
  authReady.value = true
  await settled()
  expect(update.mock.calls).toEqual([['singlePlayer/me/g9', { played: 2, points: 5000 }]])
})

test('a failed save causes no error', async () => {
  update.mockRejectedValue(new Error('offline'))
  recordGame(settings)
  await expect(recordRound(1, 1)).resolves.toBeUndefined()
})
