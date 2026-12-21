import { expect, test } from 'vitest'
import { listsFrom } from '../../scripts/fill-my-challenges.mjs'

test('everyone who created or started a challenge gets it on their list, and dailies stay off', () => {
  expect(listsFrom({
    AAAAA: { createdBy: 'me', closesAt: 5, results: { me: {}, luke: {} } },
    BBBBB: { createdBy: 'ana', closesAt: 6 },
    '9AAAB': { createdBy: 'me', closesAt: 7, results: { me: {} } },
  })).toEqual({ 'myChallenges/me/AAAAA': 5, 'myChallenges/luke/AAAAA': 5, 'myChallenges/ana/BBBBB': 6 })
  expect(listsFrom(null)).toEqual({})
})
