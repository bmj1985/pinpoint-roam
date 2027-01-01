import { expect, test } from 'vitest'
import { pastStreaks } from '../../scripts/fill-streaks.mjs'
import * as badges from '../../src/lib/badges'
import * as daily from '../../src/lib/daily'
import { hasFinished } from '../../src/lib/roundRankings'

const lib = { ...badges, ...daily, hasFinished }
const done = { finishedAt: 5 }
const board = (day, results, track) => ({ [daily.dailyCode(day, track)]: { settings: { rounds: 5 }, results } })
const path = (day, track, uid = 'me') => `challenges/${daily.dailyCode(day, track)}/results/${uid}/streak`

test('counts days in a row by finished results, each game on its own, and starts again after a gap', () => {
  const unseen = { rounds: Array(5).fill({ score: 1 }) } // every round played, though its leaderboard was never opened
  const challenges = {
    ...board('2026-12-31', { me: done, luke: done }), ...board('2027-01-01', { me: { rounds: [{ score: 1 }] }, luke: unseen }), ...board('2027-01-02', { me: done, luke: done }),
    ...board('2026-12-30', { me: done }), ...board('2027-01-02', { me: done }, 'hare'), ABCDE: { settings: { rounds: 5 }, results: { me: done } },
  }
  expect(pastStreaks({ challenges }, lib).changes).toEqual({
    [path('2026-12-30')]: 1, [path('2026-12-31')]: 2, [path('2027-01-02')]: 1, [path('2027-01-02', 'hare')]: 1,
    [path('2026-12-31', 'daily', 'luke')]: 1, [path('2027-01-01', 'daily', 'luke')]: 2, [path('2027-01-02', 'daily', 'luke')]: 3,
  })
})
test('leaves those saved already, and lists any that differ from the saved streak', () => {
  const challenges = { ...board('2026-12-31', { me: { ...done, streak: 7 } }), ...board('2027-01-01', { me: done }) }
  const { changes, differ } = pastStreaks({ challenges, players: { me: { streak: { count: 1, best: 1, lastDay: '2027-01-01' } } } }, lib)
  expect(changes).toEqual({ [path('2027-01-01')]: 2 })
  expect(differ).toEqual([{ uid: 'me', track: 'daily', day: '2027-01-01', results: 2, saved: 1 }])
})
