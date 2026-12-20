import { beforeEach, describe, expect, test } from 'vitest'
import { nextTick, reactive } from 'vue'
import { formatDistance, gameHint, hasSum, judgeGuess } from '../../src/lib/geo'
import { challengeWindows, formatClock, speedMultiplier, TIME_LIMITS, useUsualTimeLimit } from '../../src/lib/movement'
import { formatCountdown } from '../../src/lib/time'
import { CODE_LENGTH, randomCode } from '../../src/lib/codes'
import { serveOutlines } from '../support/outlines'

const game = (s) => ({ region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 6, ...s })

describe('a whole guess, with the real outlines', () => {
  beforeEach(serveOutlines)
  const columbus = { lat: 40, lng: -83 }
  test('Madrid for Columbus, in No move World: distance only', async () => {
    const result = await judgeGuess({ lat: 40.42, lng: -3.7 }, columbus, game({ movement: 'none' }), 0)
    expect(result).toEqual({ distanceKm: expect.any(Number), score: 195 })
  })
  test('Madrid for Columbus, in a No move World challenge made with scoring 5', async () => {
    expect(await judgeGuess({ lat: 40.42, lng: -3.7 }, columbus, game({ movement: 'none', scoring: 5 }), 0)).toMatchObject({
      score: 484, countryPenalty: 200, continentPenalty: 300, latitudeBonus: 484, latitudeOff: 0.4,
    })
  })
  test('spot on, at the buzzer with speed on', async () => {
    expect(await judgeGuess(columbus, columbus, game({ timeLimit: 300, speed: true }), 310)).toEqual({
      distanceKm: 0, score: 2500, distanceScore: 5000, seconds: 310, multiplier: 0.5,
    })
  })
  test('in a game where the place doesn\'t count', async () => {
    expect(await judgeGuess(columbus, columbus, { region: 'world', movement: 'move', timeLimit: 0 }, 0)).toEqual({ distanceKm: 0, score: 5000 })
  })
})

test('"How it works" lines under the settings', () => {
  expect(gameHint(game())).toBe('')
  expect(gameHint(game({ region: 'usa' }))).toBe('')
  expect(gameHint(game({ region: 'europe', timeLimit: 60, speed: true }))).toBe(
    'After a 10-second free look, the faster you guess, the more you score.')
  expect(gameHint(game({ movement: 'none' }))).toBe('Look all around from one spot.')
  const five = (s) => game({ scoring: 5, ...s })
  expect(gameHint(five())).toBe('The wrong country costs 200 points, and the wrong continent 300 more.')
  expect(gameHint(five({ region: 'usa' }))).toBe('The wrong state costs 200 points.')
  expect(gameHint(five({ movement: 'none' }))).toMatch(/^Look all around from one spot\..*within 10° of the right latitude earns/)
  expect(gameHint(game({ movement: 'none', scoring: 2 }))).toContain('The right country or continent earns a bonus.')
  expect(gameHint(game({ movement: 'none', scoring: 2, region: 'asia' }))).toContain('The right country earns a bonus.')
  expect(gameHint(game({ scoring: undefined }))).toBe('')
})

test('a round shows its sum only when more than distance counted', () => {
  expect(hasSum({ score: 4000, distanceScore: 4000 })).toBe(false)
  expect(hasSum(undefined)).toBe(false)
  expect([{ multiplier: 1 }, { countryPenalty: 200 }, { continentPenalty: 300 }, { latitudeBonus: 5 }].every(hasSum)).toBe(true)
})

test.each([[0.0254, '25 m'], [0.9994, '999 m'], [1, '1.0 km'], [99.94, '99.9 km'], [1234.5, '1,235 km']])('%d km reads "%s"', (km, text) =>
  expect(formatDistance(km)).toBe(text))
test.each([[0, '0:00'], [65, '1:05'], [300, '5:00'], [1800, '30:00'], [3600, '60:00']])('%d seconds reads "%s"', (s, text) => expect(formatClock(s)).toBe(text))
test.each([[-5, '0m 00s'], [185_000, '3m 05s'], [18_720_000, '5h 12m'], [180_000_000, '2d 2h']])('%d ms left reads "%s"', (ms, text) =>
  expect(formatCountdown(ms)).toBe(text))

test('the time limits on offer', () =>
  expect(TIME_LIMITS.map((t) => t.seconds)).toEqual([0, 60, 120, 180, 300, 1800, 3600]))

test('speed in long rounds still drops evenly to half at the buzzer', () => {
  expect(speedMultiplier(10 + 300, 3600)).toBe(0.96) // 5 minutes into an hour
  expect(speedMultiplier(10 + 1800, 3600)).toBe(0.75)
  expect(speedMultiplier(10 + 3600, 3600)).toBe(0.5)
  expect(speedMultiplier(10 + 900, 1800)).toBe(0.75)
})

test('a challenge is open at least as long as one person takes to play it', () => {
  expect(challengeWindows(5, 120)).toEqual([1, 3, 6, 12, 24])
  expect(challengeWindows(5, 0)).toEqual([1, 3, 6, 12, 24])
  expect(challengeWindows(3, 1800)).toEqual([3, 6, 12, 24]) // 1 h 30 min
  expect(challengeWindows(5, 3600)).toEqual([6, 12, 24])
  expect(challengeWindows(10, 3600)).toEqual([12, 24])
})

test('choosing No move sets 2 minutes, and going back restores the earlier limit', async () => {
  const form = reactive({ movement: 'move', timeLimit: 300 })
  useUsualTimeLimit(form)
  form.movement = 'none'
  await nextTick()
  expect(form.timeLimit).toBe(120)
  form.movement = 'move'
  await nextTick()
  expect(form.timeLimit).toBe(300)
})

test('codes have 5 characters that can\'t be mixed up, and fit the database rule', () => {
  const codes = Array.from({ length: 500 }, randomCode)
  expect(CODE_LENGTH).toBe(5)
  expect(codes.every((c) => /^[A-HJKMNP-Z2-9]{5}$/.test(c))).toBe(true)
  expect(new Set(codes).size).toBeGreaterThan(490)
})
