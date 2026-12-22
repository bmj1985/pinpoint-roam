// @vitest-environment happy-dom
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { currentUser } from '../../src/lib/firebase'
import { deleteChallenge, removalFor } from '../../src/lib/removeChallenge'
import { onValue } from '../support/database.js'

vi.mock('../../src/lib/firebase', () => import('../support/firebase.js'))

const mine = (results, more) => ({ createdBy: 'me', closesAt: 5, results, ...more })
const me = { name: 'Me', total: 4000, finishedAt: 2 }
const luke = { name: 'Luke', total: 0 }

describe('what its creator can do with a challenge', () => {
  test('delete it while nobody has played, or only they have', () => {
    expect(removalFor('ABCDE', mine(), 'me')).toBe('delete')
    expect(removalFor('ABCDE', mine({ me }), 'me')).toBe('delete')
  })
  test('only hide it once someone else has started', () => {
    expect(removalFor('ABCDE', mine({ luke }), 'me')).toBe('hide')
    expect(removalFor('ABCDE', mine({ me, luke }), 'me')).toBe('hide')
  })
  test("nothing with someone else's, a daily, or one that isn't there", () => {
    expect(removalFor('ABCDE', mine({ me }, { createdBy: 'luke' }), 'me')).toBeNull()
    expect(removalFor('9ABCD', mine(), 'me')).toBeNull()
    expect(removalFor('ABCDE', null, 'me')).toBeNull()
    expect(removalFor('ABCDE', { closesAt: 5 }, undefined)).toBeNull()
  })
})

describe('deleting', () => {
  const data = () => JSON.parse(sessionStorage.getItem('test:database')).data
  const save = (value) => sessionStorage.setItem('test:database', JSON.stringify({ data: value, log: [] }))
  const saved = (results) => save({ challenges: { ABCDE: mine(results), OTHER: mine() }, myChallenges: { me: { ABCDE: 5, OTHER: 5 } } })
  beforeEach(() => {
    sessionStorage.clear()
    currentUser.value = { uid: 'me' }
  })
  test.each([['nobody has played', undefined], ['only you have played', { me }]])('takes away the challenge and its place on your list when %s', async (_, results) => {
    saved(results)
    expect(await deleteChallenge('ABCDE')).toBe(true)
    expect(Object.keys(data().challenges)).toEqual(['OTHER'])
    expect(data().myChallenges.me).toEqual({ OTHER: 5 })
  })
  test('takes it off the list for everyone too', async () => {
    save({ challenges: { ABCDE: mine(undefined, { listed: true }) }, myChallenges: { me: { ABCDE: 5 } }, listedChallenges: { ABCDE: 5, OTHER: 5 } })
    expect(await deleteChallenge('ABCDE')).toBe(true)
    expect(data().listedChallenges).toEqual({ OTHER: 5 })
  })
  test('leaves everything alone if someone else has started since', async () => {
    saved({ me, luke })
    expect(await deleteChallenge('ABCDE')).toBe(false)
    expect(data().challenges.ABCDE.results).toEqual({ me, luke })
    expect(data().myChallenges.me.ABCDE).toBe(5)
  })
  test('puts your result back if someone starts at that very moment', async () => {
    saved({ me })
    let joined = false
    const stop = onValue('challenges/ABCDE', (snap) => {
      if (joined || snap.val().results.me) return
      joined = true
      const all = data()
      all.challenges.ABCDE.results.luke = luke
      save(all)
    })
    expect(await deleteChallenge('ABCDE')).toBe(false)
    stop()
    expect(joined).toBe(true)
    expect(data().challenges.ABCDE.results).toEqual({ me, luke })
    expect(data().myChallenges.me.ABCDE).toBe(5)
  })
  test('one already deleted on another device just leaves your list', async () => {
    save({ challenges: {}, myChallenges: { me: { ABCDE: 5 } } })
    expect(await deleteChallenge('ABCDE')).toBe(true)
    expect(data().myChallenges.me).toEqual({})
  })
  test('says so if the database refuses', async () => {
    saved({ me })
    sessionStorage.setItem('test:refuse-writes', 'yes')
    await expect(deleteChallenge('ABCDE')).rejects.toThrow()
    expect(data().challenges.ABCDE.results).toEqual({ me })
  })
})
