import { expect, test } from 'vitest'
import { describeSettings, openChallenges } from '../../src/lib/openChallenges'

const settings = { region: 'world', movement: 'none', rounds: 5, timeLimit: 120, speed: true }

test('settings in one line', () => {
  expect(describeSettings(settings)).toBe('World · No move · 5 rounds · 2 min per round · speed counts')
  expect(describeSettings({ region: 'usa', rounds: 3, timeLimit: 0 })).toBe('United States · Move around · 3 rounds · no time limit')
  expect(describeSettings({ ...settings, region: 'gone', speed: false })).toBe('gone · No move · 5 rounds · 2 min per round')
})

test('the open list: soonest to close first, without players or scores', () => {
  const data = {
    LATER: { closesAt: 300, settings, results: { me: { total: 10 }, ana: { finishedAt: 5, total: 4000 } } },
    SOON2: { closesAt: 200, settings, name: 'Friday', results: { me: { finishedAt: 5 } } },
    FRESH: { closesAt: 400, settings },
    ENDED: { closesAt: 100, settings },
  }
  const list = openChallenges(data, 'me', 100)
  expect(list.map((c) => [c.code, c.name, c.mine, c.finished])).toEqual([
    ['SOON2', 'Friday', 'finished', 1], ['LATER', '', 'started', 1], ['FRESH', '', 'new', 0],
  ])
  expect(JSON.stringify(list)).not.toMatch(/ana|4000/)
  expect(openChallenges(null, 'me', 100)).toEqual([])
})

test('the daily has its own card, so it is left out of the open list', () => {
  const settings = { region: 'world', rounds: 5, timeLimit: 300 }
  const list = openChallenges({ '9AAAB': { closesAt: 10, settings }, ABCDE: { closesAt: 20, settings } }, 'me', 0)
  expect(list.map((c) => c.code)).toEqual(['ABCDE'])
})
