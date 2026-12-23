import { describe, expect, test } from 'vitest'
import { worthALook } from '../../src/lib/cheatFlags'
import { haversineKm, scoreGuess } from '../../src/lib/geo'

const NOW = Date.parse('2026-12-21T12:00:00Z')
const PLACE = { panoId: 'P', lat: 40, lng: -83 }
const accuracy = { rounds: 3, region: 'world', movement: 'move', timeLimit: 300, speed: false, scoring: 7 }

/** An honest guess `north` degrees off, scored the way the game does it. */
function honest(north = 0, settings = accuracy, seconds = 60) {
  const pin = { lat: PLACE.lat + north, lng: PLACE.lng }
  const distanceKm = haversineKm(pin, PLACE)
  return { ...pin, distanceKm, ...scoreGuess(distanceKm, settings, seconds) }
}
const NEAR = 0.001 // about 360 feet
const MILES_40 = 0.6
const total = (rounds) => rounds.reduce((s, r) => s + r.score, 0)
const result = (rounds, change = {}) => ({ name: 'Luke', startedAt: NOW - 1000, rounds, total: total(rounds), ...change })
const game = (rounds, { settings = accuracy, ...change } = {}) =>
  ({ name: 'Friday', settings, locations: rounds.map(() => PLACE), results: { luke: result(rounds, change) } })
const timed = (seconds, more = {}) => ({ startedAt: NOW, guessedAt: NOW + seconds * 1000, away: 0, awaySeconds: 0, ...more })
const look = (challenge, checks, since = 0) => worthALook({ ABCDE: challenge }, checks && { ABCDE: { luke: checks } }, since)
const texts = (...args) => look(...args).flatMap((p) => p.reasons.map((r) => r.text))

test('ordinary play is not flagged', () => {
  expect(look(game([honest(3), honest(NEAR), { timedOut: true, score: 0 }]), [timed(90), timed(80), timed(300)])).toEqual([])
  expect(worthALook(null, null)).toEqual([])
})

test('nor are points that go by the time limit', () => {
  const settings = { ...accuracy, timeLimit: 60, scoring: 8 }
  expect(look(game([honest(20, settings)], { settings }))).toEqual([])
  expect(texts(game([honest(20, settings)]))).toEqual([expect.stringMatching(/Round 1: the score is/)]) // too many for scoring 7
})

describe('scores that do not add up', () => {
  test.each([
    ['a raised round score', () => game([{ ...honest(20), score: 5000 }]), /Round 1: the score is 5,000, but the pin is worth/],
    ['a shorter distance than the pin', () => game([{ ...honest(20), distanceKm: 0.1, score: 5000 }]), /Round 1: the score is 5,000/],
    ['points for a round without a pin', () => game([{ timedOut: true, score: 4000 }]), /Round 1: 4,000 points without a pin/],
    ['a total above its rounds', () => game([honest(20)], { total: 9999 }), /The total is 9,999, but the rounds add up to/],
  ])('%s', (_, make, text) => expect(texts(make())).toEqual([expect.stringMatching(text)]))

  test('says who and where', () =>
    expect(look(game([honest(1)], { total: 1 }))).toEqual([{ id: 'luke', name: 'Luke', reasons: [expect.objectContaining({ code: 'ABCDE', challenge: 'Friday' })] }]))

  test.each([6, 7])('scoring %d with speed counts what speed took', (scoring) => {
    const settings = { ...accuracy, speed: true, scoring }
    expect(look(game([honest(5, settings, 200)], { settings }))).toEqual([])
    expect(texts(game([{ ...honest(5, settings, 200), score: 4900 }], { settings }))).toHaveLength(1)
  })
  test('a faster time than the database saw', () => {
    const settings = { ...accuracy, speed: true }
    expect(texts(game([honest(5, settings, 12)], { settings }), [timed(200)])).toEqual([expect.stringMatching(/Round 1: scored as 12 seconds, but took 200/)])
    expect(look(game([honest(5, settings, 195)], { settings }), [timed(200)])).toEqual([])
  })
  test('older rules: penalties and bonuses changed along the way, so only a score above the possible counts', () => {
    const settings = { ...accuracy, scoring: 5 }
    const base = honest(10, { ...settings, scoring: 7 })
    expect(look(game([{ ...base, score: base.score - 200, countryPenalty: 200 }], { settings }))).toEqual([])
    expect(texts(game([{ ...base, score: base.score + 900 }], { settings }))).toHaveLength(1)
  })
  test('older rules: a latitude bonus is part of the score, up to its most', () => {
    const settings = { ...accuracy, movement: 'none', scoring: 5 }
    const base = honest(68, { ...settings, scoring: 7 }) // about 4,700 miles off
    const round = { ...base, continentPenalty: 300, countryPenalty: 200, latitudeOff: 1.7, latitudeBonus: 432, score: 432 }
    expect(look(game([round], { settings }))).toEqual([])
    expect(texts(game([{ ...round, latitudeBonus: 4000, score: 4000 }], { settings }))).toHaveLength(1)
  })
  test('the very first challenges, scored another way, are left out', () => {
    const { scoring, ...settings } = accuracy
    expect(look(game([{ ...honest(20), score: 1234 }], { settings }))).toEqual([])
  })
})

describe('fast and close', () => {
  test('two rounds within 650 feet in under 15 seconds', () => {
    expect(texts(game([honest(NEAR), honest(NEAR), honest(5)]), [timed(9), timed(12), timed(5)]))
      .toEqual([expect.stringMatching(/Round 1: .* in 9 seconds/), expect.stringMatching(/Round 2: .* in 12 seconds/)])
  })
  test('one is luck', () => expect(look(game([honest(NEAR), honest(NEAR)]), [timed(9), timed(15)])).toEqual([]))
  test('adds up over several challenges', () => {
    const challenges = { ABCDE: game([honest(NEAR)]), FGHJK: game([honest(NEAR)]) }
    const checks = { ABCDE: { luke: [timed(9)] }, FGHJK: { luke: [timed(9)] } }
    expect(worthALook(challenges, checks)[0].reasons.map((r) => r.code).sort()).toEqual(['ABCDE', 'FGHJK'])
  })
  test('famous places are left out: many are known on sight', () => {
    const settings = { ...accuracy, region: 'famous' }
    expect(look(game([honest(NEAR), honest(NEAR)], { settings }), [timed(9), timed(9)])).toEqual([])
  })
  test('past games where speed counted saved their own times', () => {
    const settings = { ...accuracy, speed: true }
    expect(texts(game([honest(NEAR, settings, 8), honest(NEAR, settings, 8)], { settings }))).toHaveLength(2)
  })
})

describe('past the time limit', () => {
  test('a pin sent well after the clock ran out', () =>
    expect(texts(game([honest(5)]), [timed(400)])).toEqual([expect.stringMatching(/Round 1: guessed 100 seconds after the time limit/)]))
  test('not for a slow connection, a timeout, or no limit', () => {
    expect(look(game([honest(5)]), [timed(320)])).toEqual([])
    expect(look(game([{ timedOut: true, score: 0 }]), [timed(4000)])).toEqual([])
    expect(look(game([honest(5)], { settings: { ...accuracy, timeLimit: 0 } }), [timed(4000)])).toEqual([])
  })
})

describe('leaving mid-round', () => {
  const away = (awaySeconds) => timed(120, { away: 2, awaySeconds })
  test('a long time away, then a very close guess', () =>
    expect(texts(game([honest(NEAR)]), [away(45)])).toEqual([expect.stringMatching(/Round 1: away 45 seconds, then guessed .* off/)]))
  test('not a short one, nor a guess that was no better for it', () => {
    expect(look(game([honest(NEAR)]), [away(19)])).toEqual([])
    expect(look(game([honest(MILES_40)]), [away(200)])).toEqual([])
  })
})

test('only games since the start of the period, most reasons first', () => {
  const old = game([honest(1)], { total: 1, startedAt: NOW - 1e9 })
  expect(look(old, null, NOW - 1e6)).toEqual([])
  const two = game([honest(1)], { total: 1 })
  two.results.ana = { ...result([{ ...honest(20), score: 5000 }]), name: 'Ana', total: 1 }
  expect(worthALook({ ABCDE: two }, null).map((p) => p.name)).toEqual(['Ana', 'Luke'])
})
