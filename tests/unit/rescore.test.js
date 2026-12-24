import { describe, expect, test } from 'vitest'
import { rescore } from '../../scripts/rescore.mjs'
import * as badges from '../../src/lib/badges'
import * as daily from '../../src/lib/daily'
import * as geo from '../../src/lib/geo'
import * as movement from '../../src/lib/movement'
import * as past from '../../src/lib/pastChallenges'
import * as ranks from '../../src/lib/roundRankings'
import * as solo from '../../src/lib/soloDaily'

const lib = { ...badges, ...daily, ...geo, ...movement, ...past, ...ranks, ...solo }
const run = (data) => rescore(data, lib, 5000)
const HOUR = { region: 'world', movement: 'move', rounds: 1, timeLimit: 3600, speed: false, scoring: 8 }
const result = (score, distanceKm, more = {}) => ({ name: 'x', finishedAt: 100, total: score, rounds: [{ lat: 1, lng: 2, distanceKm, score, ...more }] })
const challenge = (results, settings = {}, more = {}) => ({ closesAt: 4000, settings: { ...HOUR, ...settings }, results, ...more })
/** The database after the changes. */
function applied(data, changes) {
  const after = structuredClone(data)
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split('/')
    const last = keys.pop()
    const parent = keys.reduce((tree, key) => (tree[key] ??= {}), after)
    if (value === null) delete parent[last]
    else parent[last] = value
  }
  return after
}

describe('scoring past games again', () => {
  test('a long game gets the curve for long rounds, and its total follows', () => {
    const data = { challenges: { A: challenge({ me: result(4781, 40.2336) }) } } // 25 miles
    const { changes } = run(data)
    expect(changes).toEqual({
      'challenges/A/settings/scoring': 15,
      'challenges/A/results/me/rounds/0': { lat: 1, lng: 2, distanceKm: 40.2336, score: 3840 },
      'challenges/A/results/me/total': 3840,
    })
    expect(run(applied(data, changes)).changes).toEqual({})
  })
  test('old penalties go, speed counts as it does now, and a round without a guess stays 0', () => {
    const settings = { timeLimit: 60, speed: true, scoring: 4, rounds: 2 }
    const me = result(100, 0, { distanceScore: 5000, seconds: 70, multiplier: 0.5, countryPenalty: 200 })
    me.rounds.push({ timedOut: true, score: 0 })
    const { changes } = run({ challenges: { A: challenge({ me }, settings) } })
    expect(changes['challenges/A/settings/scoring']).toBe(14)
    expect(changes['challenges/A/results/me/rounds/0']).toEqual({ lat: 1, lng: 2, distanceKm: 0, score: 500, distanceScore: 5000, seconds: 70, multiplier: 0.1 })
    expect(changes['challenges/A/results/me/rounds/1']).toBeUndefined()
    expect(changes['challenges/A/results/me/total']).toBe(500)
  })
  test('a challenge with a guess that cannot be scored again is left whole', () => {
    const { changes, report } = run({ challenges: { A: challenge({ me: result(4663, 40), you: result(10, undefined) }) } })
    expect(changes).toEqual({})
    expect(report.skipped).toEqual(['A'])
  })
  test('a game someone is in the middle of waits for a later run', () => {
    const { finishedAt: _, ...open } = result(4781, 40.2336)
    const data = (startedAt) => ({ challenges: { A: challenge({ me: { ...open, startedAt } }, { rounds: 3 }) } })
    const late = 100 * 3_600_000
    expect(rescore(data(late - 60_000), lib, late)).toMatchObject({ changes: {}, report: { playing: ['A'] } })
    expect(rescore(data(late - 20 * 3_600_000), lib, late).changes['challenges/A/settings/scoring']).toBe(15)
  })
  test('"Your daily" games too, with the choices they were played with', () => {
    const code = daily.dailyCode('2026-12-21')
    const { changes } = run({ soloResults: { me: { [code]: { day: '2026-12-21', ...result(4902, 40.2336), timeLimit: 3600, speed: false, scoring: 7 } } } })
    expect(changes[`soloResults/me/${code}/scoring`]).toBe(15)
    expect(changes[`soloResults/me/${code}/total`]).toBe(3840)
  })
  test('a win moves to the new winner, with its badge, and the old one keeps theirs', () => {
    // The order turns because one was slow in a speed round scored the old way.
    const settings = { timeLimit: 60, speed: true, scoring: 7 }
    const data = {
      challenges: { A: challenge({ me: result(3500, 0, { seconds: 70, multiplier: 0.7 }), you: result(3000, 1000, { seconds: 5, multiplier: 1 }) }, settings) },
      players: { me: { wins: { A: 2 }, badges: { 'first-win': 1 } }, you: { streak: { count: 1 } } },
    }
    const { changes, report } = run(data)
    expect(changes).toMatchObject({ 'players/me/wins/A': null, 'players/you/wins/A': 2, 'players/you/badges/first-win': 100 })
    expect(changes).not.toHaveProperty('players/me/badges/first-win')
    expect(report.winners).toEqual(['A'])
  })
  test('a pin within 150 feet in a long game now earns Spot on, and holders left without a 5,000 are listed', () => {
    const { changes, report } = run({
      challenges: { A: challenge({ me: result(4999, 0.04), you: result(5000, 0.05) }) },
      players: { me: { streak: { count: 1 } }, you: { badges: { 'spot-on': 7 } } },
    })
    expect(changes['players/me/badges/spot-on']).toBe(100)
    expect(changes).not.toHaveProperty('players/you/badges/spot-on')
    expect(report.lostSpotOn).toEqual(['you'])
  })
})
