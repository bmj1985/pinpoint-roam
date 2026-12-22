// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { currentUser } from '../../src/lib/firebase'
import { forgetListing, listChallenge, retryListings, setListed, unlisted } from '../../src/lib/myChallenges'

vi.mock('../../src/lib/firebase', () => import('../support/firebase.js'))

const CLOSES = 5_000
const stored = () => JSON.parse(sessionStorage.getItem('test:database'))
const listed = () => stored().data.myChallenges?.me ?? {}
const refuse = (yes) => sessionStorage.setItem('test:refuse-lists', yes ? 'yes' : 'no')
const wait = (ms) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.clear()
  localStorage.clear()
  unlisted.value = {}
  currentUser.value = { uid: 'me' }
  sessionStorage.setItem('test:database', JSON.stringify({ data: { challenges: { ABCDE: { closesAt: CLOSES } } }, log: [] }))
})
afterEach(async () => {
  await vi.runAllTimersAsync() // nothing carries over to the next test
  vi.useRealTimers()
})

test('a challenge goes on the list at once, and leaves nothing behind to retry', async () => {
  listChallenge('me', 'ABCDE', CLOSES)
  await wait(50)
  expect(listed()).toEqual({ ABCDE: CLOSES })
  expect(localStorage.length).toBe(0)
})

test('dailies are never listed', async () => {
  listChallenge('me', '9ABCD', CLOSES)
  await wait(50)
  expect(listed()).toEqual({})
  expect(localStorage.length).toBe(0)
})

test('a refused save is tried again, quietly if that works', async () => {
  refuse(true)
  listChallenge('me', 'ABCDE', CLOSES)
  await wait(500)
  refuse(false)
  await wait(2_000)
  expect(listed()).toEqual({ ABCDE: CLOSES })
  expect(unlisted.value).toEqual({})
})

test('after the last try it is reported, and trying again clears that', async () => {
  refuse(true)
  listChallenge('me', 'ABCDE', CLOSES)
  await wait(20_000)
  expect(unlisted.value).toEqual({ ABCDE: 'me' })
  refuse(false)
  retryListings('me')
  await wait(50)
  expect(listed()).toEqual({ ABCDE: CLOSES })
  expect(unlisted.value).toEqual({})
  expect(localStorage.length).toBe(0)
})

test('one whose challenge is gone is dropped without a word', async () => {
  refuse(true)
  listChallenge('me', 'GONE2', CLOSES)
  await wait(20_000)
  expect(unlisted.value).toEqual({})
  expect(localStorage.length).toBe(0)
})

test('forgetting one, as when it is deleted, stops the retries', async () => {
  refuse(true)
  listChallenge('me', 'ABCDE', CLOSES)
  await wait(500)
  forgetListing('me', 'ABCDE')
  refuse(false)
  await wait(20_000)
  expect(listed()).toEqual({})
  expect(localStorage.length).toBe(0)
})

test('signing out stops the retries, which carry on for that player next time', async () => {
  refuse(true)
  listChallenge('me', 'ABCDE', CLOSES)
  await wait(500)
  currentUser.value = null
  refuse(false)
  await wait(20_000)
  expect(listed()).toEqual({})
  expect(unlisted.value).toEqual({})
  currentUser.value = { uid: 'me' }
  retryListings('me')
  await wait(50)
  expect(listed()).toEqual({ ABCDE: CLOSES })
})

test('a creator lists a challenge for everyone, or makes it link-only again, in one save', async () => {
  sessionStorage.setItem('test:database', JSON.stringify({ data: { challenges: { ABCDE: { createdBy: 'me', closesAt: CLOSES } } }, log: [] }))
  await Promise.all([setListed('ABCDE', CLOSES, true), wait(50)])
  expect(stored().data).toMatchObject({ challenges: { ABCDE: { listed: true } }, listedChallenges: { ABCDE: CLOSES } })
  await Promise.all([setListed('ABCDE', CLOSES, false), wait(50)])
  expect(stored().data.challenges.ABCDE).toEqual({ createdBy: 'me', closesAt: CLOSES })
  expect(stored().data.listedChallenges).toEqual({})
  expect(stored().log).toHaveLength(2)
})
