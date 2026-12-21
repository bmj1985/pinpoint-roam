import { describe, expect, test } from 'vitest'
import { evenPace, googleLoads, summarise } from '../../src/lib/adminStats'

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
  expect(week.at(-1)).toEqual({ key: '2026-12-16', single: 2, challenge: 1, maps: 5, viewers: 4, phone: 0, wide: 0, players: 2 })
  expect(week[0]).toEqual({ key: '2026-12-10', single: 0, challenge: 0, maps: 0, viewers: 0, phone: 0, wide: 0, players: 0 })
  const long = summarise({}, { '2026-01-15': { games: 3 } }, {}, 0, NOW)
  expect(long.unit).toBe('month')
  expect(long.buckets).toHaveLength(12)
  expect(long.buckets[0]).toMatchObject({ key: '2026-01', single: 3 })
})

describe('players: different people who played at least a round', () => {
  const settings = { region: 'world', rounds: 3 }
  const game = (results) => ({ createdAt: ago(3), closesAt: NOW + DAY, settings, results })
  const alone = (days, played = 1) => ({ startedAt: ago(days), movement: 'move', timeLimit: 0, played, points: 1 })
  const own = (days, rounds) => ({ startedAt: ago(days), total: 1, ...(rounds && { rounds }) })
  const playersOn = (challenges, single, solo, span = 7) =>
    Object.fromEntries(summarise(challenges, {}, single, span, NOW, solo).buckets.filter((b) => b.players).map((b) => [b.key, b.players]))

  test('someone who plays several games, of any kind, counts once a day', () => {
    const challenges = { A: game({ ana: play('Ana', 'phone', [1, 2]), ben: play('Ben', 'phone', [1], 1) }), B: game({ ana: play('Ana', 'wide', [3]) }) }
    const single = { ana: { g1: alone(0), g2: alone(0), g3: alone(1) }, cat: { g1: alone(0) } }
    const solo = { ana: { X: own(0, [round(1)]) }, dan: { X: own(0, { 0: round(1) }), W: own(2, [round(1)]) } }
    expect(playersOn(challenges, single, solo)).toEqual({ '2026-12-14': 1, '2026-12-15': 2, '2026-12-16': 3 })
  })
  test('starting a game without finishing a round is not playing', () => {
    expect(playersOn({ A: game({ ana: { name: 'Ana', startedAt: ago(0) } }) }, { ben: { g1: alone(0, 0) } }, { cat: { X: own(0) } })).toEqual({})
  })
  test('over a long span, once a month', () => {
    const solo = { ana: { X: own(0, [round(1)]), Y: own(5, [round(1)]), Z: own(200, [round(1)]) }, ben: { X: own(3, [round(1)]) } }
    expect(playersOn({}, {}, solo, 0)).toEqual({ '2026-05': 1, '2026-12': 2 })
  })
  test('works without the results of "Your daily", and leaves out days outside the span', () => {
    expect(playersOn({}, { ana: { g1: alone(0), g2: alone(10) } }, null)).toEqual({ '2026-12-16': 1 })
  })
  test('days are Pacific days', () => {
    const late = { ana: { X: { startedAt: Date.parse('2026-12-16T07:30:00Z'), rounds: [round(1)] } } }
    expect(playersOn({}, {}, late)).toEqual({ '2026-12-15': 1 })
  })
})

test('each way of playing has its own average, older No move counters being speed', () => {
  const of = (movement, scoring) => stats(7).styles.find((s) => s.label === movement && s.scoring === scoring)
  expect(of('Move around', 'Accuracy only')).toMatchObject({ rounds: 4, average: 2000 })
  expect(of('No move', 'Speed counts')).toMatchObject({ games: 3, rounds: 6, average: 3167 }) // (6,000 + 13,000) ÷ 6
  expect(of('No move', 'Accuracy only')).toMatchObject({ rounds: 0, average: null })
})

test('settings used', () => {
  const rows = (title) => Object.fromEntries(stats(7).settings.find((s) => s.title === title).rows.map((r) => [r.label, r.value]))
  expect(rows('Region')).toEqual({ World: 4, 'United States': 0, Europe: 0, Asia: 0, Africa: 0, 'Famous places': 0 })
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

describe("Google's count, split into the live site and development", () => {
  const TIME = Date.parse('2026-12-21T06:44:00Z') // still the 20th in California
  const own = { loadsToday: 135, loadsMonth: 373 }
  const set = { day: '2026-12-20', loads: 654, used: 301, month: 1446 }
  test.each([
    ['both counts', set, { limit: 654, today: { total: 301, live: 135, dev: 166 }, month: { total: 1446, live: 373, dev: 1073 } }],
    ['no monthly count saved yet', { ...set, month: undefined }, { limit: 654, today: { total: 301, live: 135, dev: 166 }, month: { total: 373, live: 373, dev: null } }],
    ['the live site is ahead of the last hourly count', { ...set, used: 120 }, { limit: 654, today: { total: 135, live: 135, dev: 0 }, month: { total: 1446, live: 373, dev: 1073 } }],
    ["yesterday's count: the month still stands", { ...set, day: '2026-12-19' }, { limit: 654, today: { total: 135, live: 135, dev: null }, month: { total: 1446, live: 373, dev: 1073 } }],
    ["last month's count", { ...set, day: '2026-11-30' }, { limit: 654, today: { total: 135, live: 135, dev: null }, month: { total: 373, live: 373, dev: null } }],
    ['nothing saved', null, { limit: 300, today: { total: 135, live: 135, dev: null }, month: { total: 373, live: 373, dev: null } }],
  ])('%s', (_, saved, expected) => expect(googleLoads(own, saved, TIME)).toEqual(expected))
})

describe('an even pace through the month, in Pacific days', () => {
  test.each([
    ['the month has just started', '2026-12-01T08:00:00Z', 0],
    ['a day in', '2026-12-02T08:00:00Z', 290],
    ['noon on the 16th of 31 days: half way', '2026-12-16T20:00:00Z', 4500],
    ['late on the 20th', '2026-12-21T06:54:00Z', 5793],
    ['the last minute', '2027-01-01T07:59:00Z', 9000],
    ['a 30 day month', '2026-11-16T08:00:00Z', 4500],
    ['midnight in summer', '2026-07-01T07:00:00Z', 0],
  ])('%s', (_, now, pace) => expect(evenPace(9000, Date.parse(now))).toBe(pace))
})

test("Google's limits follow today and this month, whatever the span", () => {
  expect(stats(7).google).toEqual({ loadsToday: 9, loadsMonth: 19 })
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

const play = (name, device, scores, days = 0) => ({ name, device, startedAt: ago(days), rounds: scores.map(round) })
const deviceStats = (results) =>
  summarise({ GAME2: { createdAt: ago(1), closesAt: NOW + DAY, settings: { region: 'world', rounds: 3 }, results } }, {}, {}, 7, NOW)

test('challenge plays on phones and on desktops or tablets, in total and per day', () => {
  const { devices, buckets } = deviceStats({
    ana: play('Ana', 'phone', [3000]), ben: play('Ben', 'phone', [1000], 1), cat: play('Cat', 'wide', [2000]),
    old: { name: 'Old', startedAt: ago(0), rounds: [round(5000)] }, // from before devices were saved
  })
  expect(devices.rows).toEqual([{ label: 'Phone', value: 2 }, { label: 'Desktop or tablet', value: 1 }])
  expect(devices.counted).toBe(3)
  expect(buckets.at(-1)).toMatchObject({ key: '2026-12-16', phone: 1, wide: 1 })
  expect(buckets.at(-2)).toMatchObject({ key: '2026-12-15', phone: 1, wide: 0 })
  expect(stats(7).devices.counted).toBe(0)
})

test('average score per player on each device, most rounds first, up to 10 each', () => {
  const results = {
    ana: play('Ana', 'phone', [3000, 4000]),
    ben: play('Ben', 'wide', [1000, 2000, 3000]),
    cat: play('Cat', 'wide', [4000, 5000]),
    old: { name: 'Old', startedAt: ago(0), rounds: [round(5000)] },
  }
  for (let i = 0; i < 11; i++) results[`p${i}`] = play(`P${i}`, 'phone', [100])
  const { devices } = deviceStats(results)
  const phone = devices.scores.find((d) => d.label === 'Phone')
  const wide = devices.scores.find((d) => d.label === 'Desktop or tablet')
  expect(phone).toMatchObject({ players: 12, rounds: 13, average: Math.round((7000 + 1100) / 13) })
  expect(phone.top).toHaveLength(10)
  expect(phone.top[0]).toEqual({ id: 'ana', name: 'Player 2', rounds: 2, average: 3500 })
  expect(wide).toMatchObject({ players: 2, rounds: 5, average: 3000 })
  expect(wide.top.map((p) => [p.name, p.rounds, p.average])).toEqual([['Player 1', 3, 2000], ['Player 2', 2, 4500]].map(([n, r, a], i) => [i ? 'Player 3' : n, r, a]))
  expect(JSON.stringify(devices.scores)).not.toMatch(/Ana|Ben|Cat/)
})

test('a player keeps one anonymous name across both devices', () => {
  const { devices } = deviceStats({
    ana: { ...play('Ana', 'phone', [3000]) },
    ben: play('Ben', 'wide', [1000, 2000]),
  })
  const both = summarise({
    A: { createdAt: ago(1), closesAt: NOW + DAY, settings: { region: 'world', rounds: 3 }, results: { ana: play('Ana', 'phone', [3000]) } },
    B: { createdAt: ago(1), closesAt: NOW + DAY, settings: { region: 'world', rounds: 3 }, results: { ana: play('Ana', 'wide', [1000, 2000]) } },
  }, {}, {}, 7, NOW).devices.scores
  expect(both.map((d) => d.top.map((p) => p.name))).toEqual([['Player 1'], ['Player 1']])
  expect(devices.scores.map((d) => d.top.map((p) => p.name))).toEqual([['Player 2'], ['Player 1']])
})
