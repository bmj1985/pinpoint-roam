import { describe, expect, test } from 'vitest'
import { finalMapPins, mapPadding } from '../../src/lib/roundRankings'

const at = (lat, lng, score) => ({ lat, lng, distanceKm: 1, score })
const player = (id, total, color, rounds) => ({ id, name: id, total, color, rounds })
const answers = [{ lat: 1, lng: 1, panoId: 'a' }, { lat: 2, lng: 2, panoId: 'b' }]
const ana = player('ana', 9000, '#a', [at(10, 10, 5000), at(20, 20, 4000)])
const me = player('me', 6000, '#m', [at(11, 11, 3000), { timedOut: true, score: 0 }])
const luke = player('luke', 4000, '#l', [at(12, 12, 1000), at(22, 22, 4000)])

describe("the Final map's pins", () => {
  const pins = finalMapPins([ana, me, luke], answers, 'me')
  test("every round's answer, numbered", () => {
    expect(pins.map((r) => [r.label, r.answer])).toEqual([['1', { lat: 1, lng: 1 }], ['2', { lat: 2, lng: 2 }]])
  })
  test("your guess and the round's winner", () => {
    expect(pins[0].guesses.map((g) => [g.id, g.lat, g.mine, g.winner])).toEqual([['me', 11, true, false], ['ana', 10, false, true]])
  })
  test('a timed out round has no pin, and every winner of a tie shows', () => {
    expect(pins[1].guesses.map((g) => [g.id, g.color, g.winner])).toEqual([['ana', '#a', true], ['luke', '#l', true]])
  })
  test('a winning guess of yours shows once', () => {
    expect(finalMapPins([ana, me], answers, 'ana')[0].guesses.map((g) => [g.id, g.mine, g.winner])).toEqual([['ana', true, true]])
  })
  test("someone who didn't finish sees only the winners", () => {
    expect(finalMapPins([ana, me], answers, 'stranger')[0].guesses.map((g) => g.id)).toEqual(['ana'])
  })
  test('nobody finished: answers only', () => {
    expect(finalMapPins([], answers, 'me').map((r) => r.guesses)).toEqual([[], []])
  })
})

describe('keeping the points clear of the card', () => {
  const map = { left: 0, top: 0, right: 1600, bottom: 900, width: 1600, height: 900 }
  test('a card along the bottom keeps the bottom clear', () => {
    expect(mapPadding({ left: 570, right: 1030, top: 500, bottom: 876 }, map)).toEqual({ top: 60, left: 40, right: 40, bottom: 440 })
  })
  test('a tall card on the bottom still leaves 40% of the map', () => {
    expect(mapPadding({ left: 570, right: 1030, top: 100, bottom: 876 }, map).bottom).toBe(540)
  })
  test('a card down the left side keeps the left clear instead', () => {
    expect(mapPadding({ left: 24, right: 484, top: 24, bottom: 876 }, map)).toEqual({ top: 60, left: 524, right: 40, bottom: 60 })
  })
  test('no card: the usual margins', () => {
    expect(mapPadding(null, map)).toEqual({ top: 60, left: 40, right: 40, bottom: 60 })
  })
})
