import { describe, expect, test } from 'vitest'
import { BADGES, COUNTRY_STEPS, PICKABLE_COUNTRIES, countryKey, gameBadges, nextStreak, streakNow, winBadges } from '../../src/lib/badges'

describe('the daily streak', () => {
  test('the first daily starts it at 1', () =>
    expect(nextStreak(null, '2026-12-21')).toEqual({ count: 1, best: 1, lastDay: '2026-12-21' }))
  test('the next day adds one', () =>
    expect(nextStreak({ count: 3, best: 5, lastDay: '2026-12-20' }, '2026-12-21')).toEqual({ count: 4, best: 5, lastDay: '2026-12-21' }))
  test('and can set a new best', () =>
    expect(nextStreak({ count: 5, best: 5, lastDay: '2026-12-31' }, '2027-01-01')).toEqual({ count: 6, best: 6, lastDay: '2027-01-01' }))
  test('the same day again changes nothing', () =>
    expect(nextStreak({ count: 3, best: 5, lastDay: '2026-12-21' }, '2026-12-21')).toEqual({ count: 3, best: 5, lastDay: '2026-12-21' }))
  test('an older daily (yesterday\'s board, seen today) changes nothing', () =>
    expect(nextStreak({ count: 3, best: 5, lastDay: '2026-12-21' }, '2026-12-20')).toEqual({ count: 3, best: 5, lastDay: '2026-12-21' }))
  test('a missed day starts again, keeping the best', () =>
    expect(nextStreak({ count: 9, best: 9, lastDay: '2026-12-19' }, '2026-12-21')).toEqual({ count: 1, best: 9, lastDay: '2026-12-21' }))
  test('a streak shows while today\'s daily can still keep it going', () => {
    expect(streakNow({ count: 4, lastDay: '2026-12-21' }, '2026-12-21')).toBe(4)
    expect(streakNow({ count: 4, lastDay: '2026-12-20' }, '2026-12-21')).toBe(4)
    expect(streakNow({ count: 4, lastDay: '2026-12-19' }, '2026-12-21')).toBe(0)
    expect(streakNow(null, '2026-12-21')).toBe(0)
  })
})

const round = (score, distanceKm = 50) => ({ score, distanceKm })
const none = { badges: {}, countries: {}, streak: null, wins: {} }

describe('badges from a finished game', () => {
  test('Spot on: a guess within 200 m', () => {
    expect(gameBadges({ rounds: [round(4000), round(5000, 0.19)], total: 9000 }, none).badges).toEqual(['spot-on'])
    expect(gameBadges({ rounds: [round(5000, 0.21)], total: 5000 }, none).badges).toEqual([])
  })
  test('Perfect game: 25,000 in a 5-round game', () => {
    const five = Array(5).fill(round(5000, 1))
    expect(gameBadges({ rounds: five, total: 25000 }, none).badges).toEqual(['perfect'])
    expect(gameBadges({ rounds: five.slice(0, 3), total: 15000 }, none).badges).toEqual([])
  })
  test('nothing earned twice', () => {
    expect(gameBadges({ rounds: [round(5000, 0.1)], total: 5000 }, { ...none, badges: { 'spot-on': 1 } }).badges).toEqual([])
  })
  describe('countries guessed right, over any number of games', () => {
    const names = [...PICKABLE_COUNTRIES].sort()
    const seenAll = (n) => Object.fromEntries(names.slice(0, n).map((name) => [countryKey(name), true]))
    test('every country the game can pick: 212', () => {
      expect(PICKABLE_COUNTRIES.size).toBe(212)
      expect(COUNTRY_STEPS).toEqual([50, 100, 150, 200])
    })
    test('a new country is noted, by a key the database accepts', () => {
      const result = gameBadges({ rounds: [round(100), round(100)], total: 200, countries: ['Antigua and Barb.', 'France'] }, none)
      expect(result).toEqual({ badges: [], countries: ['Antigua and Barb%2E', 'France'], streak: null })
      expect(countryKey('Antigua and Barb.')).not.toMatch(/[.#$[\]/]/)
    })
    test('one already counted, a wrong guess, or not one the game picks, adds nothing', () => {
      const saved = { ...none, countries: { France: true } }
      expect(gameBadges({ rounds: [round(1), round(1), round(1)], total: 3, countries: ['France', null, 'Antarctica'] }, saved).countries).toEqual([])
    })
    test.each([[49, 'countries-50'], [99, 'countries-100'], [149, 'countries-150'], [199, 'countries-200']])('the %ith new one earns %s', (before, id) => {
      const next = names[before]
      const earlier = Object.fromEntries(COUNTRY_STEPS.filter((n) => n <= before).map((n) => [`countries-${n}`, 1]))
      expect(gameBadges({ rounds: [round(1)], total: 1, countries: [next] }, { ...none, badges: earlier, countries: seenAll(before) }).badges).toEqual([id])
    })
    test('the last one earns Every country', () => {
      const badges = Object.fromEntries(COUNTRY_STEPS.map((n) => [`countries-${n}`, 1]))
      expect(gameBadges({ rounds: [round(1)], total: 1, countries: [names.at(-1)] }, { ...none, badges, countries: seenAll(211) }).badges)
        .toEqual(['countries-all'])
    })
    test('steps missed on the way are given together', () => {
      expect(gameBadges({ rounds: [round(1), round(1)], total: 2, countries: names.slice(99, 101) }, { ...none, countries: seenAll(99) }).badges)
        .toEqual(['countries-50', 'countries-100'])
    })
  })
  test('a daily adds to the streak, and 7 and 30 days in a row earn badges', () => {
    const six = { count: 6, best: 6, lastDay: '2026-12-20' }
    expect(gameBadges({ rounds: [round(100)], total: 100, daily: '2026-12-21' }, { ...none, streak: six }))
      .toMatchObject({ badges: ['streak-7'], streak: { count: 7, best: 7, lastDay: '2026-12-21' } })
    const longer = { count: 29, best: 29, lastDay: '2026-12-20' }
    expect(gameBadges({ rounds: [round(100)], total: 100, daily: '2026-12-21' }, { ...none, streak: longer, badges: { 'streak-7': 1 } }).badges)
      .toEqual(['streak-30'])
  })
})

describe('wins', () => {
  const board = (myPlace, players = 3) => ({ closed: true, players, myPlace })
  test('First win: first of two or more in a closed challenge', () => {
    expect(winBadges('ABCDE', board(1), none)).toEqual({ win: true, badges: ['first-win'] })
  })
  test('no win while it is still open, alone, or not first', () => {
    expect(winBadges('ABCDE', { ...board(1), closed: false }, none).win).toBe(false)
    expect(winBadges('ABCDE', board(1, 1), none).win).toBe(false)
    expect(winBadges('ABCDE', board(2), none).win).toBe(false)
  })
  test('Five wins, counting each challenge once', () => {
    const four = { ...none, badges: { 'first-win': 1 }, wins: { A: true, B: true, C: true, D: true } }
    expect(winBadges('E', board(1), four)).toEqual({ win: true, badges: ['five-wins'] })
    expect(winBadges('D', board(1), four)).toEqual({ win: false, badges: [] })
  })
})

test('the country badges say the pin has to be in the right country', () => {
  const about = (id) => BADGES.find((b) => b.id === id).about
  expect(about('countries-50')).toBe('Put your pin in the right country, for 50 different countries')
  expect(about('countries-all')).toBe('Put your pin in the right country, for all 212 countries the game picks')
})

test('every badge has an icon, a name and what it takes', () => {
  expect(BADGES.map((b) => b.id)).toEqual(['first-win', 'five-wins', 'spot-on', 'perfect', 'streak-7', 'streak-30', 'countries-50', 'countries-100', 'countries-150', 'countries-200', 'countries-all'])
  for (const b of BADGES) expect(b).toEqual({ id: expect.any(String), icon: expect.any(String), name: expect.any(String), about: expect.any(String) })
})
