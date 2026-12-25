import { describe, expect, test } from 'vitest'
import { awayReport, awayTime } from '../../src/lib/awayReport'

const NOW = Date.parse('2026-12-21T12:00:00Z')
const PLACE = { lat: 40, lng: -83 }
const check = (away, awaySeconds, at = NOW) => ({ startedAt: at, guessedAt: at + 90_000, away, awaySeconds })
const game = (results, name = 'Friday', settings = { movement: 'move', timeLimit: 300, speed: false }) => ({
  name,
  settings,
  locations: [PLACE, PLACE, PLACE],
  results: Object.fromEntries(Object.entries(results).map(([id, rounds]) => [id, { name: id.toUpperCase(), rounds }])),
})
const near = { ...PLACE, score: 5000 }
const far = { lat: -40, lng: 100, score: 3 }

test('counts every round with time away, however far off the guess or short the time', () => {
  const report = awayReport(
    { ABCDE: game({ ana: [near, far, { timedOut: true, score: 0 }] }) },
    { ABCDE: { ana: [check(1, 48), check(2, 1, NOW + 1), check(1, 0, NOW + 2)] } },
  )
  expect(report).toMatchObject({ rounds: 3, awayRounds: 3, seconds: 49, unfinished: 0 })
  const [ana] = report.players
  expect(ana).toMatchObject({ name: 'ANA', played: 3, times: 4, seconds: 49 })
  expect(ana.rounds.map((r) => [r.round, r.seconds, r.score])).toEqual([[3, 0, 0], [2, 1, 3], [1, 48, 5000]]) // newest first
  expect(ana.rounds[0].km).toBeNull()
  expect(ana.rounds[1].km).toBeGreaterThan(10_000)
  expect(ana.rounds[2]).toMatchObject({ km: 0, took: 90, code: 'ABCDE', challenge: 'Friday' })
})

test('adds up a player over challenges, longest away first, and leaves out those who stayed', () => {
  const report = awayReport(
    { ABCDE: game({ ana: [near], bo: [near], cy: [near] }), FGHJK: game({ ana: [far] }) },
    { ABCDE: { ana: [check(1, 10)], bo: [check(1, 15)], cy: [check(0, 0)] }, FGHJK: { ana: [check(1, 10)] } },
  )
  expect(report.players.map((p) => [p.id, p.seconds, p.played])).toEqual([['ana', 20, 2], ['bo', 15, 1]])
  expect(report).toMatchObject({ rounds: 4, awayRounds: 3, seconds: 35 })
})

describe('only while the clock runs', () => {
  const seconds = (settings, took, awaySeconds) => {
    const checks = { ABCDE: { ana: [{ startedAt: NOW, guessedAt: NOW + took * 1000, away: 1, awaySeconds }] } }
    return awayReport({ ABCDE: game({ ana: [near] }, 'Friday', settings) }, checks)
  }
  const limit = (timeLimit, speed = false) => ({ movement: 'move', timeLimit, speed })

  test.each([
    ['back in time: all of it', limit(300), 200, 100, 100],
    ['back a day later: only until time ran out', limit(300), 86_400, 86_200, 100],
    ['away from the start: the whole limit', limit(300), 86_400, 86_400, 300],
    ['the free look comes before the limit', limit(300, true), 1310, 1200, 200],
    ['and so does a short round\'s countdown', limit(30), 133, 120, 20],
    ['a slow connection never makes it negative', limit(300), 310, 2, 0],
  ])('%s', (_, settings, took, away, counted) => {
    const report = seconds(settings, took, away)
    expect(report.seconds).toBe(counted)
    expect(report.players[0].rounds).toHaveLength(1)
  })
  test('shows the round as ending with its clock', () =>
    expect(seconds(limit(300), 86_400, 86_200).players[0].rounds[0].took).toBe(300))
  test('rounds without a time limit are left out, and counted apart', () =>
    expect(seconds(limit(0), 500, 100)).toEqual({ rounds: 0, awayRounds: 0, seconds: 0, unfinished: 0, noClock: 1, players: [] }))
})

test('goes by when each round started', () => {
  const checks = { ABCDE: { ana: [check(1, 10, NOW - 5000), check(1, 20)] } }
  expect(awayReport({ ABCDE: game({ ana: [near, near] }) }, checks, NOW - 1000)).toMatchObject({ rounds: 1, seconds: 20 })
})

test('a round without a guess is counted apart, since its time away is not saved yet', () => {
  const report = awayReport({ ABCDE: game({ ana: [] }) }, { ABCDE: { ana: [{ startedAt: NOW }] } })
  expect(report).toEqual({ rounds: 0, awayRounds: 0, seconds: 0, unfinished: 1, noClock: 0, players: [] })
})

test('nothing recorded', () => {
  expect(awayReport(null, null).players).toEqual([])
  expect(awayReport({}, { GONE2: { ana: [check(1, 5)] } }).rounds).toBe(0)
})

test.each([[0, 'under 1s'], [48, '48s'], [185, '3m 05s'], [7800, '2h 10m']])('%d seconds is "%s"', (s, text) => expect(awayTime(s)).toBe(text))
