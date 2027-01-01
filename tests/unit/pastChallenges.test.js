import { describe, expect, test } from 'vitest'
import { allTime, FEWEST_GAMES, inMyGames, pastEntries, pastRow, PRACTICE_GAMES, rankLine, topPlayers } from '../../src/lib/pastChallenges'
import { boardCloses, dailyCode } from '../../src/lib/daily'

const settings = { region: 'world', movement: 'move', rounds: 5, timeLimit: 300, speed: false, scoring: 7 }
const result = (name, total, more = {}) => ({ name, finishedAt: 9, total, rounds: Array(5).fill({ score: total / 5, distanceKm: 100 }), ...more })
const game = (results, more = {}) => ({ name: 'A game', closesAt: 1000, settings, results, ...more })

describe('what has closed', () => {
  const noon = Date.parse('2026-12-23T18:00:00Z')
  test('every daily since the first on every track, up to yesterday, and your own closed challenges, newest first', () => {
    const between = boardCloses('2026-12-21') + 5
    const list = pastEntries({ OPEN2: noon + 1, MINE2: between }, noon)
    expect(list).toEqual([
      { code: dailyCode('2026-12-22'), closesAt: boardCloses('2026-12-22'), day: '2026-12-22', daily: true, track: 'daily' },
      { code: 'MINE2', closesAt: between, day: '2026-12-22', daily: false },
      { code: dailyCode('2026-12-21'), closesAt: boardCloses('2026-12-21'), day: '2026-12-21', daily: true, track: 'daily' },
      { code: dailyCode('2026-12-20'), closesAt: boardCloses('2026-12-20'), day: '2026-12-20', daily: true, track: 'daily' },
    ])
  })
  test('Hare and Tortoise start on their first day', () => {
    const day = (code) => pastEntries(null, Date.parse('2026-12-24T18:00:00Z')).filter((e) => e.closesAt === boardCloses(code)).map((e) => e.track)
    expect(day('2026-12-22')).toEqual(['daily'])
    expect(day('2026-12-23')).toEqual(['daily', 'hare', 'tortoise'])
  })
  test("a day's dailies come before the challenges that closed on it, even one that closed after their board did", () => {
    // In local time, as a challenge goes under the day it closed on here.
    const closed = (hour) => new Date(2026, 11, 22, hour).getTime()
    const mine = { EARLY: closed(3), LATER: closed(23) }
    expect(pastEntries(mine, noon).map((e) => e.code)).toEqual([dailyCode('2026-12-22'), 'LATER', 'EARLY', dailyCode('2026-12-21'), dailyCode('2026-12-20')])
  })
  test("a daily isn't past until its day is over everywhere", () => {
    const codes = (time) => pastEntries(null, Date.parse(time)).map((e) => e.code)
    expect(codes('2026-12-21T11:59:00Z')).toEqual([])
    expect(codes('2026-12-21T12:00:00Z')).toEqual([dailyCode('2026-12-20')])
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
  test('a daily goes by its track and day, whatever it was saved as', () => {
    const row = (track) => pastRow(dailyCode('2026-12-21', track), game({ a: result('Ana', 9000) }, { name: 'Daily · Mon, Dec 21' }), 'me').name
    expect(['daily', 'hare'].map(row)).toEqual(['The Daily · Mon, Dec 21', 'Hare · Mon, Dec 21'])
  })
  test('nobody finished, or nobody opened that daily: left out', () => {
    expect(pastRow('AAAAA', game({ me: { name: 'Me', total: 0 } }), 'me')).toBeNull()
    expect(pastRow('AAAAA', game(undefined), 'me')).toBeNull()
    expect(pastRow('9AAAA', null, 'me')).toBeNull()
  })
})

describe('all-time', () => {
  /** n games of the same average per round for one player, each in a challenge of its own that closed at `closesAt`. */
  const games = (id, n, average, closesAt = 1000) => Array.from({ length: n }, () => game({ [id]: result(id, average * 5) }, { closesAt }))
  /** The practice games, then n that count. */
  const player = (id, n, average) => [...games(id, PRACTICE_GAMES, 0, 1), ...games(id, n, average)]

  test('20 finished games to be ranked, and the first 10 are practice', () => {
    expect([FEWEST_GAMES, PRACTICE_GAMES]).toEqual([20, 10])
  })
  test("a player's first games count toward being ranked, but not toward the average", () => {
    const { ranked } = allTime([...games('a', 10, 4000, 2), ...games('a', 10, 100, 1)]) // the later ones come first in the list
    expect(ranked).toMatchObject([{ id: 'a', place: 1, games: 20, average: 4000 }])
  })
  test('under 20 games, players share the place after the ranked ones, best average first, even above a ranked player', () => {
    const { ranked, waiting } = allTime([...games('new', 3, 4000), ...player('nearly', 9, 5000), ...player('there', 10, 1000)])
    expect(ranked.map((p) => p.id)).toEqual(['there'])
    expect(waiting).toMatchObject([{ id: 'nearly', games: 19, average: 5000, place: 2 }, { id: 'new', games: 3, average: 4000, place: 2 }])
  })
  test('the first 10 games count until the 11th, which starts the average again', () => {
    const average = (n) => allTime([...games('a', 10, 2000, 1), ...games('a', 1, 4000, 2), ...games('a', 1, 3000, 3)].slice(0, n)).waiting[0].average
    expect([1, 10, 11, 12].map(average)).toEqual([2000, 2000, 4000, 3500])
  })
  test('with nobody ranked, everyone is tied for 1st', () => {
    expect(allTime([...games('a', 2, 2000), ...games('b', 12, 3000)]).waiting.map((p) => [p.id, p.place])).toEqual([['b', 1], ['a', 1]])
  })
  test('ranked players go by average alone', () => {
    const list = [...player('many', 40, 3600), ...player('few', 10, 3800), ...player('rest', 60, 2000)]
    expect(allTime(list).ranked.map((p) => [p.id, p.place])).toEqual([['few', 1], ['many', 2], ['rest', 3]])
  })
  test('a game counts as a share of its own maximum, whatever its rounds or rules', () => {
    const old = { ...settings, movement: 'none', scoring: 2, rounds: 3 } // up to 5,200 a round
    const c = { ...game({ a: { name: 'A', finishedAt: 1, total: 15600, rounds: Array(3).fill({ score: 5200, distanceKm: 0 }) } }), settings: old }
    expect(allTime(Array(20).fill(c)).ranked[0].average).toBe(5000)
  })
  test('games with other time limits compare fairly: each counts as if its rounds were 5 minutes', () => {
    const at = (s, score, seconds) => ({ ...game({ a: { name: 'A', finishedAt: 1, total: score * 5, rounds: Array(5).fill({ score, distanceKm: 804.672, seconds }) } }), settings: { ...settings, ...s } })
    const average = (c) => allTime(Array(20).fill(c)).ranked[0].average
    expect(average(at({ scoring: 8, timeLimit: 60 }, 4177))).toBeCloseTo(3344)
    expect(average(at({ scoring: 8, timeLimit: 1800 }, 1866))).toBeCloseTo(3344)
    expect(average(at({ scoring: 15, timeLimit: 3600 }, 1536))).toBeCloseTo(3344)
    expect(average(at({ scoring: 7, timeLimit: 60 }, 3344))).toBeCloseTo(3344)
    expect(average(at({ scoring: 10, timeLimit: 60, speed: true }, 2089, 70))).toBeCloseTo(1672)
    expect(average(at({ scoring: 12, timeLimit: 60, speed: true }, 1044, 70))).toBeCloseTo(836)
    expect(average(at({ scoring: 14, timeLimit: 60, speed: true }, 418, 70))).toBeCloseTo(334)
    const missed = at({ scoring: 8, timeLimit: 60 }, 0)
    missed.results.a.rounds = Array(5).fill({ score: 0, timedOut: true })
    expect(average(missed)).toBe(0)
  })
  test('a daily that someone quits partway counts, with nothing for the rounds not played', () => {
    const quit = (rounds, more) => game({ a: { name: 'A', total: 4000 * Object.keys(rounds).length, rounds } }, more)
    const two = { 0: { score: 4000, distanceKm: 50 }, 1: { score: 4000, distanceKm: 50 } }
    const daily = { daily: '2026-12-25' }
    expect(allTime([quit(two, daily)]).waiting).toMatchObject([{ id: 'a', games: 1, wins: 0, average: 1600 }])
    // In a challenge, or with no round played, it still counts for nothing.
    expect(allTime([quit(two), quit({}, daily)]).waiting).toEqual([])
    // Other round times are evened out too.
    const short = quit({ 0: { score: 4177, distanceKm: 804.672 } }, { ...daily, settings: { ...settings, scoring: 8, timeLimit: 60 } })
    expect(allTime([short]).waiting[0].average).toBeCloseTo(3344 / 5)
  })
  test('finishing a daily that someone else quit is not a win', () => {
    const c = game({ a: result('A', 9000), b: { name: 'B', total: 100, rounds: [{ score: 100 }] } }, { daily: '2026-12-25' })
    expect(allTime([c]).waiting.map((p) => [p.id, p.games, p.wins])).toEqual([['a', 1, 0], ['b', 1, 0]])
  })
  test('wins need someone else to have finished, first games included, and unfinished games count for nothing', () => {
    const { ranked } = allTime([
      game({ a: result('A', 9000), b: result('B', 8000) }, { closesAt: 1 }), game({ a: result('A', 9000), b: { name: 'B', total: 100, rounds: [{ score: 100 }] } }),
      ...games('a', 18, 1000), ...games('b', 19, 1000),
    ])
    expect(ranked.map((p) => [p.id, p.games, p.wins]).sort()).toEqual([['a', 20, 1], ['b', 20, 0]])
  })
  test('shows the name and photo from the latest game, and shares a place on a dead heat', () => {
    const latest = game({ a: result('New name', 5000, { photoURL: 'new' }), b: result('b', 5000) }, { closesAt: 2000 })
    const { ranked } = allTime([latest, ...games('a', 19, 1000), ...games('b', 19, 1000)])
    expect(ranked.find((p) => p.id === 'a')).toMatchObject({ name: 'New name', photoURL: 'new' })
    expect(ranked.map((p) => p.place)).toEqual([1, 1])
  })
  test('nothing played yet', () => expect(allTime([null, game(undefined)])).toEqual({ ranked: [], waiting: [] }))
  test('"My challenges" keeps only the games you finished or started', () => {
    const mine = game({ me: result('Me', 1), luke: result('Luke', 2) })
    expect(inMyGames([mine, game({ luke: result('Luke', 2) }), null], 'me')).toEqual([mine])
  })
})

describe('the top 10', () => {
  const ranked = Array.from({ length: 12 }, (_, i) => ({ id: `r${i + 1}`, place: i + 1, games: 20 }))
  const waiting = [{ id: 'w1', place: 13, games: 19 }, { id: 'w2', place: 13, games: 7 }]
  const ids = (list) => list.map((p) => p.id)

  test('only the first 10, with a lower player apart below them', () => {
    const { top, me, below } = topPlayers({ ranked, waiting }, 'r11')
    expect(ids(top)).toEqual(ids(ranked.slice(0, 10)))
    expect([me.id, below]).toEqual(['r11', true])
    expect(topPlayers({ ranked, waiting }, 'w2')).toMatchObject({ me: { id: 'w2' }, below: true })
  })
  test('a player among the first 10 is not listed twice, and one with no games not at all', () => {
    expect(topPlayers({ ranked, waiting }, 'r10')).toMatchObject({ me: { id: 'r10' }, below: false })
    expect(topPlayers({ ranked, waiting }, 'nobody')).toMatchObject({ me: undefined, below: false })
  })
  test('those not ranked yet fill the places left', () => {
    expect(ids(topPlayers({ ranked: ranked.slice(0, 1), waiting }, 'w1').top)).toEqual(['r1', 'w1', 'w2'])
  })
  test('says your rank, or how many games it takes', () => {
    expect(rankLine({ ranked }, ranked[10])).toBe('Your rank: 11th of 12')
    expect(rankLine({ ranked }, waiting[0])).toBe("You're tied for 13th: 1 game to be ranked")
    expect(rankLine({ ranked }, waiting[1])).toBe("You're tied for 13th: 13 games to be ranked")
    expect(rankLine({ ranked }, undefined)).toBe("You have no games here yet: 20 games to be ranked")
  })
})
