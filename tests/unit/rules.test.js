import { units } from '../../src/lib/settings'
import { beforeEach, describe, expect, test } from 'vitest'
import { nextTick, reactive } from 'vue'
import { formatDistance, gameHint, hasSum, judgeGuess } from '../../src/lib/geo'
import { challengeWindows, clampTime, formatHours, describeLimit, formatClock, formLimit, QUICK_TIMES, roundsTotal, speedMultiplier, useUsualTimeLimit } from '../../src/lib/movement'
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
  expect(gameHint(game({ timeLimit: 10, speed: true }))).toBe('The faster you guess, the more you score.')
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

// Feet up to 1,000, then miles: a decimal below 100, whole after that.
test.each([
  [0, '0 ft'], [0.0254, '83 ft'], [0.2, '656 ft'], [0.3047, '1,000 ft'], [0.305, '0.2 mi'], [1, '0.6 mi'], [160, '99.4 mi'],
  [160.9, '100 mi'], [1234.5, '767 mi'], [5020, '3,119 mi'],
])('%d km reads "%s"', (km, text) =>
  expect(formatDistance(km)).toBe(text))
// In Settings a player can pick kilometres: meters below 1 km, then km the same way.
test.each([
  [0, '0 m'], [0.0254, '25 m'], [0.9994, '999 m'], [0.9996, '1.0 km'], [1, '1.0 km'], [99.94, '99.9 km'], [99.96, '100 km'], [5020.4, '5,020 km'],
])('%d km reads "%s" in kilometers', (km, text) => {
  units.value = 'km'
  try {
    expect(formatDistance(km)).toBe(text)
  } finally {
    units.value = 'miles'
  }
})
test.each([[0, '0:00'], [65, '1:05'], [300, '5:00'], [3599, '59:59'], [3600, '1:00:00'], [5405, '1:30:05'], [10800, '3:00:00']])('%d seconds reads "%s"', (s, text) => expect(formatClock(s)).toBe(text))
test.each([[-5, '0m 00s'], [185_000, '3m 05s'], [18_720_000, '5h 12m'], [180_000_000, '2d 2h']])('%d ms left reads "%s"', (ms, text) =>
  expect(formatCountdown(ms)).toBe(text))

test('the time box keeps to whole minutes from 1 to 180, and says when it changed what was typed', () => {
  expect(QUICK_TIMES).toEqual([10, 20, 30, 60, 120, 300, 600, 1800, 3600])
  const clamp = (typed) => clampTime(typed, 'minutes', 300)
  expect(clamp('90')).toEqual({ seconds: 5400, note: '' })
  expect(clamp(180)).toEqual({ seconds: 10800, note: '' })
  expect(clamp('0')).toEqual({ seconds: 60, note: 'Changed to 1 minute, the shortest allowed.' })
  expect(clamp('-3')).toEqual({ seconds: 60, note: 'Changed to 1 minute, the shortest allowed.' })
  expect(clamp('500')).toEqual({ seconds: 10800, note: 'Changed to 180 minutes, the longest allowed.' })
  expect(clamp('2.6')).toEqual({ seconds: 180, note: 'Changed to 3 minutes: whole minutes only.' })
  expect(clamp('')).toEqual({ seconds: 300, note: '' })
  expect(clamp('abc')).toEqual({ seconds: 300, note: '' })
})

test('or whole seconds from 10 up to a minute', () => {
  const clamp = (typed) => clampTime(typed, 'seconds', 30)
  expect(clamp('45')).toEqual({ seconds: 45, note: '' })
  expect(clamp('5')).toEqual({ seconds: 10, note: 'Changed to 10 seconds, the shortest allowed.' })
  expect(clamp('90')).toEqual({ seconds: 60, note: 'Changed to 60 seconds. Choose minutes for longer rounds.' })
  expect(clamp('12.4')).toEqual({ seconds: 12, note: 'Changed to 12 seconds: whole seconds only.' })
})

test('a form\'s time limit in seconds', () => {
  expect(formLimit({ noLimit: true, seconds: 600 })).toBe(0)
  expect(formLimit({ noLimit: false, seconds: 10 })).toBe(10)
})

test('the live total under the time box', () => {
  expect(roundsTotal(5, 600)).toBe('5 rounds × 10 min = up to 50 min')
  expect(roundsTotal(3, 60)).toBe('3 rounds × 1 min = up to 3 min')
  expect(roundsTotal(5, 1800)).toBe('5 rounds × 30 min = up to 2 h 30 min')
  expect(roundsTotal(10, 10800)).toBe('10 rounds × 180 min = up to 30 h')
  expect(roundsTotal(3, 10)).toBe('3 rounds × 10 sec = up to 30 sec')
  expect(roundsTotal(3, 20)).toBe('3 rounds × 20 sec = up to 1 min')
  expect(roundsTotal(5, 20)).toBe('5 rounds × 20 sec = up to 1 min 40 sec')
  expect(roundsTotal(5, 0)).toBe('')
})

test('hours and minutes in words', () => {
  expect(formatHours(50)).toBe('50 min')
  expect(formatHours(60)).toBe('1 h')
  expect(formatHours(450)).toBe('7 h 30 min')
})

test('a time limit in words', () => {
  expect(describeLimit(0)).toBe('No limit')
  expect(describeLimit(10)).toBe('10 seconds')
  expect(describeLimit(60)).toBe('1 minute')
  expect(describeLimit(5400)).toBe('90 minutes')
})

test('speed in long rounds still drops evenly to 70% at the buzzer', () => {
  expect(speedMultiplier(10 + 300, 3600, 7)).toBe(0.98) // 5 minutes into an hour
  expect(speedMultiplier(10 + 1800, 3600, 7)).toBe(0.85)
  expect(speedMultiplier(10 + 3600, 3600, 7)).toBe(0.7)
  expect(speedMultiplier(10 + 900, 1800, 7)).toBe(0.85)
})

test('a challenge is open at least as long as one person takes to play it', () => {
  expect(challengeWindows(5, 120)).toEqual([1, 3, 6, 12, 24])
  expect(challengeWindows(5, 0)).toEqual([1, 3, 6, 12, 24])
  expect(challengeWindows(3, 1800)).toEqual([3, 6, 12, 24]) // 1 h 30 min
  expect(challengeWindows(5, 3600)).toEqual([6, 12, 24])
  expect(challengeWindows(5, 10800)).toEqual([24])
  expect(challengeWindows(10, 10800)).toEqual([]) // 30 hours: only Custom days are long enough
})

test('choosing No move sets 2 minutes, and going back restores the earlier limit', async () => {
  const form = reactive({ movement: 'move', noLimit: true, seconds: 300 })
  useUsualTimeLimit(form)
  form.movement = 'none'
  await nextTick()
  expect(form).toMatchObject({ noLimit: false, seconds: 120 })
  form.movement = 'move'
  await nextTick()
  expect(form).toMatchObject({ noLimit: true, seconds: 300 })
})

test('codes have 5 characters that can\'t be mixed up, and fit the database rule', () => {
  const codes = Array.from({ length: 500 }, randomCode)
  expect(CODE_LENGTH).toBe(5)
  expect(codes.every((c) => /^[A-HJKMNP-Z2-9]{5}$/.test(c))).toBe(true)
  expect(new Set(codes).size).toBeGreaterThan(490)
})
