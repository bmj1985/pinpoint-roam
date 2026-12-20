import { describe, expect, test } from 'vitest'
import { finalRanking, hasFinished, medianKm, ordinal, roundRanking, totalKm } from '../../src/lib/roundRankings'

// Standings come from the challenge store: finished players, best total first.
const player = (id, total, rounds) => ({ id, name: id, total, rounds })
const ana = player('Ana', 7312, [{ score: 4812 }, { score: 2500 }])
const me = player('Me', 7000, [{ score: 3000 }, { score: 4000 }])
const luke = player('Luke', 5812, [{ score: 4812 }, { score: 1000 }])
const standings = [ana, me, luke]

test.each([[1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [11, '11th'], [12, '12th'], [13, '13th'], [21, '21st'], [22, '22nd'], [23, '23rd'], [101, '101st'], [111, '111th']])(
  '%d is %s', (n, text) => expect(ordinal(n)).toBe(text))

test.each([
  ['opened the leaderboard', { finishedAt: 5, rounds: [{ score: 1 }] }, true],
  ['played every round', { rounds: [{ score: 1 }, { score: 0 }] }, true],
  ['played every round, as Firebase saves a list', { rounds: { 0: { score: 1 }, 1: { score: 0 } } }, true],
  ['played one of two', { rounds: [{ score: 1 }] }, false],
  ['only started', { total: 0 }, false],
])('a player who %s: finished is %s', (_, result, finished) => expect(hasFinished(result, 2)).toBe(finished))

describe('final ranking', () => {
  test('keeps the order and numbers the places', () => {
    expect(finalRanking(standings).map((p) => [p.id, p.place])).toEqual([['Ana', 1], ['Me', 2], ['Luke', 3]])
  })
  test('the same total and the same distance share a place, and the next place is skipped', () => {
    const tied = [player('A', 900, []), player('B', 900, []), player('C', 100, [])]
    expect(finalRanking(tied).map((p) => p.place)).toEqual([1, 1, 3])
  })
  test('the same total is split by the shorter distance over all rounds', () => {
    const far = player('Far', 10000, [{ score: 5000, distanceKm: 0.19 }, { score: 5000, distanceKm: 0.15 }])
    const near = player('Near', 10000, [{ score: 5000, distanceKm: 0.02 }, { score: 5000, distanceKm: 0.1 }])
    expect(finalRanking([far, near, luke]).map((p) => [p.id, p.place])).toEqual([['Near', 1], ['Far', 2], ['Luke', 3]])
  })
  test('a round without a guess counts as the farthest you can be, half way round the world', () => {
    expect(totalKm(player('Sam', 0, [{ timedOut: true, score: 0 }, { score: 0, distanceKm: 19000 }]))).toBeCloseTo(20015 + 19000, 0)
    const missed = player('Missed', 4000, [{ timedOut: true, score: 0 }, { score: 4000, distanceKm: 100 }])
    const far = player('Far', 4000, [{ score: 1, distanceKm: 19999 }, { score: 3999, distanceKm: 101 }])
    expect(finalRanking([missed, far]).map((p) => [p.id, p.place])).toEqual([['Far', 1], ['Missed', 2]])
  })
})

describe('round ranking', () => {
  test("ranks by that round's score and keeps each player's final place", () => {
    expect(roundRanking(standings, 1).map((p) => [p.id, p.score, p.place, p.finalPlace])).toEqual([
      ['Me', 4000, 1, 2],
      ['Ana', 2500, 2, 1],
      ['Luke', 1000, 3, 3],
    ])
  })
  test('the same round score shares a place, in final order', () => {
    expect(roundRanking(standings, 0).map((p) => [p.id, p.place, p.finalPlace])).toEqual([
      ['Ana', 1, 1],
      ['Luke', 1, 3],
      ['Me', 3, 2],
    ])
  })
  test('the same round score is split by the shorter distance in that round', () => {
    const far = player('Far', 9000, [{ score: 5000, distanceKm: 0.19 }])
    const near = player('Near', 5000, [{ score: 5000, distanceKm: 0.02 }])
    const ranked = roundRanking([far, near], 0)
    expect(ranked.map((p) => [p.id, p.place, p.finalPlace, p.winner])).toEqual([['Near', 1, 2, true], ['Far', 2, 1, false]])
  })
  test('marks the round winners', () => {
    expect(roundRanking(standings, 0).map((p) => p.winner)).toEqual([true, true, false])
  })
  test('a timed out round counts as 0 and still ranks', () => {
    const timedOut = player('Sam', 3000, [{ timedOut: true, score: 0 }, { score: 3000 }])
    const ranked = roundRanking([ana, timedOut], 0)
    expect(ranked.map((p) => [p.id, p.score, p.place])).toEqual([['Ana', 4812, 1], ['Sam', 0, 2]])
    expect(ranked[1].round).toEqual({ timedOut: true, score: 0 })
  })
  test("a player who didn't play the round comes last, without a place", () => {
    const short = player('Sam', 9000, [{ score: 9000 }])
    const ranked = roundRanking([short, ana], 1)
    expect(ranked.map((p) => [p.id, p.score, p.place, p.finalPlace])).toEqual([['Ana', 2500, 1, 2], ['Sam', null, null, 1]])
    expect(ranked[1].winner).toBe(false)
  })
  test('an older round saved without a score counts as 0', () => {
    expect(roundRanking([player('Old', 0, [{ lat: 1, lng: 2 }])], 0)[0].score).toBe(0)
  })
  test('nobody scoring in a round still has no winner', () => {
    const zeros = [player('A', 0, [{ score: 0 }]), player('B', 0, [{ timedOut: true, score: 0 }])]
    expect(roundRanking(zeros, 0).map((p) => p.winner)).toEqual([false, false])
  })
})

describe('median miss, shown on Final', () => {
  const km = (...d) => player('P', 0, d.map((distanceKm) => (distanceKm == null ? { timedOut: true, score: 0 } : { score: 1, distanceKm })))
  test('the middle distance of an odd number of rounds: one disaster does not move it', () => {
    expect(medianKm(km(100, 15324, 400, 300, 200))).toBe(300)
  })
  test('halfway between the middle two of an even number', () => {
    expect(medianKm(km(100, 300, 200, 9000))).toBe(250)
  })
  test('a round with no guess counts as half way round the world', () => {
    expect(medianKm(km(null, null, 100))).toBeCloseTo(Math.PI * 6371, 0)
  })
})
