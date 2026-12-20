import { describe, expect, test } from 'vitest'
import { finalMapPins, mapPadding, switchSpot } from '../../src/lib/roundRankings'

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

describe('keeping the points clear of the card, and of the Map / Satellite switch', () => {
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
  test('on a phone the switch is at the bottom: room for it there instead of at the top', () => {
    expect(mapPadding(null, map, { switchAtBottom: true })).toEqual({ top: 40, left: 40, right: 40, bottom: 116 })
    expect(mapPadding({ left: 570, right: 1030, top: 500, bottom: 876 }, map, { switchAtBottom: true }).bottom).toBe(496)
  })
})

describe('where the Map / Satellite switch sits on a phone: bottom centre, clear of the card', () => {
  const map = { left: 0, top: 0, right: 1600, bottom: 900, width: 1600, height: 900 }
  test('no card: the bottom centre of the map', () => {
    expect(switchSpot(null, map)).toEqual({ x: 800, bottom: 24 })
  })
  test('a card down the left side: centred in the map that shows', () => {
    expect(switchSpot({ left: 24, right: 484, top: 24, bottom: 876 }, map)).toEqual({ x: 1042, bottom: 24 })
  })
  test('a card along the bottom: centred just above it', () => {
    expect(switchSpot({ left: 570, right: 1030, top: 500, bottom: 876 }, map)).toEqual({ x: 800, bottom: 412 })
  })
  test('a hidden card counts as none', () => {
    expect(switchSpot({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }, map)).toEqual({ x: 800, bottom: 24 })
  })
})
