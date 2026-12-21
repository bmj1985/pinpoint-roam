import { describe, expect, test } from 'vitest'
import { allTime, FEWEST_GAMES, inMyGames, pastEntries, pastRow } from '../../src/lib/pastChallenges'
import { dailyCode, dayStarts } from '../../src/lib/daily'

const settings = { region: 'world', movement: 'move', rounds: 5, timeLimit: 300, speed: false, scoring: 7 }
const result = (name, total, more = {}) => ({ name, finishedAt: 9, total, rounds: Array(5).fill({ score: total / 5, distanceKm: 100 }), ...more })
const game = (results, more = {}) => ({ name: 'A game', closesAt: 1000, settings, results, ...more })

describe('what has closed', () => {
  const noon = Date.parse('2026-12-23T18:00:00Z')
  test('every daily since the first, up to yesterday, and your own closed challenges, newest first', () => {
    const between = dayStarts('2026-12-22') + 5
    const list = pastEntries({ OPEN2: noon + 1, MINE2: between }, noon)
    expect(list).toEqual([
      { code: dailyCode('2026-12-22'), closesAt: dayStarts('2026-12-23'), daily: true },
      { code: 'MINE2', closesAt: between, daily: false },
      { code: dailyCode('2026-12-21'), closesAt: dayStarts('2026-12-22'), daily: true },
      { code: dailyCode('2026-12-20'), closesAt: dayStarts('2026-12-21'), daily: true },
    ])
  })
  test('nothing yet on the first day', () => expect(pastEntries(null, Date.parse('2026-12-20T18:00:00Z'))).toEqual([]))
})

describe('a line on the Past tab', () => {
  test('says who won and where you came', () => {
    const row = pastRow('AAAAA', game({ me: result('Me', 9000), luke: result('Luke', 12000), ana: result('Ana', 10000) }), 'me')
    expect(row).toMatchObject({ code: 'AAAAA', name: 'A game', finished: 3, winners: [{ id: 'luke', name: 'Luke' }], myPlace: 3 })
    expect(row.about).toBe('World · Move around · 5 rounds · 5 min per round')
  })
  test('a tie has two winners, and someone who stopped early has no place', () => {
    const row = pastRow('AAAAA', game({ a: result('Ana', 9000), b: result('Bo', 9000), me: { name: 'Me', total: 5000, rounds: [{ score: 5000 }] } }), 'me')
    expect(row.winners.map((w) => w.name)).toEqual(['Ana', 'Bo'])
    expect(row).toMatchObject({ finished: 2, myPlace: null })
  })
  test('nobody finished, or nobody opened that daily: left out', () => {
    expect(pastRow('AAAAA', game({ me: { name: 'Me', total: 0 } }), 'me')).toBeNull()
    expect(pastRow('AAAAA', game(undefined), 'me')).toBeNull()
    expect(pastRow('9AAAA', null, 'me')).toBeNull()
  })
})

describe('all-time', () => {
  /** n games of the same average per round for one player, each in a challenge of its own. */
  const games = (id, n, average) => Array.from({ length: n }, () => game({ [id]: result(id, average * 5) }))
  const order = (list) => allTime(list).ranked.map((p) => p.id)

  test('ranks by average per round, pulled toward the group for few games', () => {
    // 5 games of 4,000 and 20 of 3,700: the group averages 3,760.
    const { ranked } = allTime([...games('few', 5, 4000), ...games('many', 20, 3700)])
    const [first, second] = ranked
    expect(first).toMatchObject({ id: 'few', average: 4000, games: 5 })
    expect(first.rating).toBeCloseTo((5 * 4000 + 10 * 3760) / 15)
    expect(second.rating).toBeCloseTo((20 * 3700 + 10 * 3760) / 30)
  })
  test('20 solid games beat 5 slightly better ones', () => {
    const others = games('rest', 30, 2000)
    expect(order([...games('few', 5, 3800), ...games('many', 20, 3500), ...others])).toEqual(['many', 'few', 'rest'])
  })
  test(`fewer than ${FEWEST_GAMES} games isn't ranked yet`, () => {
    const { ranked, waiting } = allTime([...games('new', 2, 5000), ...games('old', 3, 1000)])
    expect(ranked.map((p) => [p.id, p.place])).toEqual([['old', 1]])
    expect(waiting).toMatchObject([{ id: 'new', games: 2 }])
  })
  test('a game counts as a share of its own maximum, whatever its rounds or rules', () => {
    const old = { ...settings, movement: 'none', scoring: 2, rounds: 3 } // up to 5,200 a round
    const c = { ...game({ a: { name: 'A', finishedAt: 1, total: 15600, rounds: Array(3).fill({ score: 5200, distanceKm: 0 }) } }), settings: old }
    expect(allTime([c, c, c]).ranked[0].average).toBe(5000)
  })
  test('wins need someone else to have finished, and unfinished games count for nothing', () => {
    const { ranked } = allTime([
      game({ a: result('A', 9000), b: result('B', 8000) }), game({ a: result('A', 9000), b: { name: 'B', total: 100, rounds: [{ score: 100 }] } }), ...games('a', 1, 1000),
      ...games('b', 2, 1000),
    ])
    expect(ranked.map((p) => [p.id, p.games, p.wins]).sort()).toEqual([['a', 3, 1], ['b', 3, 0]])
  })
  test('shows the name and photo from the latest game, and shares a place on a dead heat', () => {
    const list = [game({ a: result('New name', 5000, { photoURL: 'new' }) }, { closesAt: 9 }), ...games('a', 2, 1000), ...games('b', 2, 1000), game({ b: result('b', 5000) })]
      .map((c, i) => ({ ...c, closesAt: i ? 1 : 9 }))
    const { ranked } = allTime(list)
    expect(ranked.find((p) => p.id === 'a')).toMatchObject({ name: 'New name', photoURL: 'new' })
    expect(ranked.map((p) => p.place)).toEqual([1, 1])
  })
  test('nothing played yet', () => expect(allTime([null, game(undefined)])).toEqual({ ranked: [], waiting: [] }))
  test('"My challenges" keeps only the games you finished or started', () => {
    const mine = game({ me: result('Me', 1), luke: result('Luke', 2) })
    expect(inMyGames([mine, game({ luke: result('Luke', 2) }), null], 'me')).toEqual([mine])
  })
})
