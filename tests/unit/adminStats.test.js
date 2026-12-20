import { describe, expect, test } from 'vitest'
import { summarise } from '../../src/lib/adminStats'

const NOW = Date.UTC(2026, 11, 16, 20)
const DAY = 86_400_000
const ago = (days) => NOW - days * DAY
const round = (score) => ({ score })

const challenges = {
  OPEN2: {
    name: 'Friday', createdAt: ago(1), closesAt: NOW + DAY, settings: { region: 'world', movement: 'none', rounds: 3, timeLimit: 120, speed: true },
    results: {
      ana: { name: 'Ana', startedAt: ago(1), finishedAt: ago(1), rounds: [round(3000), round(4000), round(5000)] },
      ben: { name: 'Ben', startedAt: ago(0), rounds: { 0: round(1000) } },
    },
  },
  OLDER: { createdAt: ago(40), closesAt: ago(39), settings: { region: 'usa', rounds: 5, timeLimit: 0 }, results: { ana: { name: 'Ana', startedAt: ago(40), rounds: [round(2000)] } } },
}
const daily = {
  '2026-12-16': { visits: 10, games: 2, finished: 1, maps: 5, viewers: 4, 'region-world': 2, 'limit-0': 1, 'limit-300': 1, 'limit-5400': 1, 'length-5': 2, 'movement-move-accuracy': 1, 'movement-none': 1, 'rounds-move-accuracy': 4, 'points-move-accuracy': 8000, 'rounds-none': 2, 'points-none': 6000, 'tz-America|New_York': 2 },
  '2026-12-01': { visits: 1, maps: 7, viewers: 3 },
  '2026-11-06': { visits: 3, games: 1, maps: 9 },
  '2026-12-17': { visits: 99 }, // a clock running ahead
}
const single = { ana: { g1: { name: 'Ana B', startedAt: ago(0), movement: 'move', timeLimit: 60, speed: false, played: 2, points: 5001 } } }
const stats = (span) => summarise(challenges, daily, single, span, NOW)

test('totals for the last 7 days count single player and challenges together', () => {
  expect(stats(7)).toMatchObject({
    first: '2026-12-10', unit: 'day', visits: 10, games: 4, singleGames: 2, singleFinished: 1, challengeGames: 2, rounds: 10,
  })
})

test('all time starts on the first day with anything in it', () => {
  expect(stats(0)).toMatchObject({ first: '2026-11-06', visits: 14, games: 6 })
})

test('charts have a column for every day, and months over a long span', () => {
  const week = stats(7).buckets
  expect(week).toHaveLength(7)
  expect(week.at(-1)).toEqual({ key: '2026-12-16', single: 2, challenge: 1, maps: 5, viewers: 4 })
  expect(week[0]).toEqual({ key: '2026-12-10', single: 0, challenge: 0, maps: 0, viewers: 0 })
  const long = summarise({}, { '2026-01-15': { games: 3 } }, {}, 0, NOW)
  expect(long.unit).toBe('month')
  expect(long.buckets).toHaveLength(12)
  expect(long.buckets[0]).toMatchObject({ key: '2026-01', single: 3 })
})

test('each way of playing has its own average, older No move counters being speed', () => {
  const of = (movement, scoring) => stats(7).styles.find((s) => s.label === movement && s.scoring === scoring)
  expect(of('Move around', 'Accuracy only')).toMatchObject({ rounds: 4, average: 2000 })
  expect(of('No move', 'Speed counts')).toMatchObject({ games: 3, rounds: 6, average: 3167 }) // (6,000 + 13,000) ÷ 6
  expect(of('No move', 'Accuracy only')).toMatchObject({ rounds: 0, average: null })
})

test('settings used', () => {
  const rows = (title) => Object.fromEntries(stats(7).settings.find((s) => s.title === title).rows.map((r) => [r.label, r.value]))
  expect(rows('Region')).toEqual({ World: 4, 'United States': 0, Europe: 0, Asia: 0, Africa: 0 })
  expect(rows('Time per round')).toEqual({ 'No limit': 1, '2 minutes': 2, '5 minutes': 1, '90 minutes': 1 })
  expect(rows('Rounds')).toEqual({ '3 rounds': 2, '5 rounds': 2, '10 rounds': 0 })
  expect(rows('Movement')).toEqual({ 'Move around': 1, 'No move': 3 })
})

test('challenges: open ones always show, the list follows the span', () => {
  const { challenges: c } = stats(7)
  expect(c).toMatchObject({ created: 1, players: 2, perChallenge: 2, finished: 1 })
  expect(c.open).toEqual([{ code: 'OPEN2', name: 'Friday', closesAt: NOW + DAY, day: '2026-12-15', region: 'World', movement: 'No move', rounds: 3, speed: true, players: 2, finished: 1, open: true }])
  expect(stats(0).challenges.list.map((x) => [x.code, x.movement, x.open])).toEqual([['OPEN2', 'No move', true], ['OLDER', 'Move around', false]])
})

test('players: one entry per account under their latest name, speed and accuracy apart', () => {
  const players = stats(7).players
  expect(players.map((p) => p.name).sort()).toEqual(['Ana B', 'Ben'])
  expect(players.find((p) => p.id === 'ana').rows).toEqual([
    { label: 'Single, accuracy', games: 1, rounds: 2, average: 2501 },
    { label: 'Challenge, speed', games: 1, rounds: 3, average: 4000 },
  ])
})

describe('time zones', () => {
  test('read as places', () => expect(stats(7).zones).toEqual([{ label: 'America / New York', value: 2 }]))
  test('the long tail is added up', () => {
    const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`tz-Zone${i}`, 20 - i]))
    const { zones } = summarise({}, { '2026-12-16': many }, {}, 7, NOW)
    expect(zones).toHaveLength(10)
    expect(zones.at(-1)).toEqual({ label: '3 other time zones', value: 11 + 10 + 9 })
  })
})

test("Google's limits follow today and this month, whatever the span", () => {
  expect(stats(7).google).toEqual({ mapsToday: 5, mapsMonth: 12, viewersMonth: 7 })
})

test('an empty database gives zeros', () => {
  expect(summarise(null, null, null, 0, NOW)).toMatchObject({
    first: '2026-12-16', games: 0, visits: 0, rounds: 0, players: [], zones: [], challenges: { created: 0, perChallenge: null, open: [], list: [] },
  })
})

test('a challenge player who played every round counts as finished, with or without opening the leaderboard', () => {
  const settings = { region: 'world', rounds: 2, timeLimit: 0 }
  const played = { TWO22: { createdAt: ago(1), closesAt: NOW + DAY, settings, results: {
    ana: { name: 'Ana', startedAt: ago(1), rounds: [round(1), round(2)] },
    ben: { name: 'Ben', startedAt: ago(1), rounds: [round(1)] },
  } } }
  expect(summarise(played, {}, {}, 7, NOW).challenges).toMatchObject({ finished: 1, open: [{ players: 2, finished: 1 }] })
})
