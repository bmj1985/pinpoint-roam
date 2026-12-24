// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useChallengeStore } from '../../src/stores/challenge'
import { useGameStore } from '../../src/stores/game'
import { currentUser } from '../../src/lib/firebase'
import { findRandomPanorama } from '../../src/lib/randomPanorama'
import { watchForNewVersion } from '../../src/lib/newVersion'
import { replace } from '../../src/lib/route'

vi.mock('firebase/database', () => import('../support/database.js'))
vi.mock('../../src/lib/firebase', () => import('../support/firebase.js'))
vi.mock('../../src/lib/randomPanorama')
vi.mock('../../src/lib/usage', async (original) => ({ ...(await original()), count: vi.fn() }))

// Copies of the game from before a new version came out must not start games by the old rules.
const PLACE = { panoId: 'P', lat: 40, lng: -83 }
const settings = { rounds: 2, region: 'world', movement: 'move', timeLimit: 300, speed: false, scoring: 8 }
const data = () => JSON.parse(sessionStorage.getItem('test:database')).data
let live, reload, stop

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  sessionStorage.setItem('test:database', JSON.stringify({
    data: { challenges: { GAME2: { createdBy: 'ana', closesAt: Date.now() + 3_600_000, settings, locations: [PLACE, PLACE] } } }, log: [],
  }))
  replace('/')
  currentUser.value = { uid: 'me', name: 'Test Player', photoURL: '' }
  findRandomPanorama.mockResolvedValue(PLACE)
  setActivePinia(createPinia())
  live = '/assets/index-NEW.js'
  reload = vi.fn()
  stop = watchForNewVersion({ running: '/assets/index-OLD.js', free: ref(false), reload, fetchPage: async () => ({ html: live, upFor: 3_600_000 }) })
})
afterEach(() => stop())

const STARTS = {
  'a single player game': () => useGameStore().startGame({ rounds: 3 }),
  'your daily': () => useGameStore().startDaily(),
  'a new challenge': () => useChallengeStore().create({ ...settings, windowHours: 24 }),
  'the daily': () => useChallengeStore().openDaily(),
  'a challenge': async () => {
    await useChallengeStore().open('GAME2')
    await useChallengeStore().start()
  },
}

test.each(Object.entries(STARTS))('%s is not started in an old copy, which reloads', async (_, start) => {
  const before = data()
  start()
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
  await new Promise((done) => setTimeout(done, 20))
  expect(useGameStore().phase).toBe('menu')
  expect(data().challenges).toEqual(before.challenges)
  expect(data().soloResults).toBeUndefined()
})

test('a challenge already under way is carried on, whatever the version', async () => {
  const ch = useChallengeStore()
  live = '/assets/index-OLD.js'
  await STARTS['a challenge']()
  live = '/assets/index-NEW.js'
  await ch.submitGuess(null)
  await ch.nextRound()
  expect(ch.view).toBe('playing')
  expect(reload).not.toHaveBeenCalled()
})
