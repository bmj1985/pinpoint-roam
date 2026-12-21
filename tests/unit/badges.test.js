import { describe, expect, test } from 'vitest'
import { ALL_BADGES, BADGES, PICKABLE_COUNTRIES, TRACKS, countryKey, gameBadges, nextStreak, streakNow, trackLevel, winBadges } from '../../src/lib/badges'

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
    })
    test('a new country is noted, by a key the database accepts', () => {
      const result = gameBadges({ rounds: [round(100), round(100)], total: 200, countries: ['Antigua and Barb.', 'France'] }, none)
      expect(result).toEqual({ badges: [], countries: ['Antigua and Barb%2E', 'France'], right: 2, streak: null })
      expect(countryKey('Antigua and Barb.')).not.toMatch(/[.#$[\]/]/)
    })
    test('one already counted, a wrong guess, or not one the game picks, adds nothing', () => {
      const saved = { ...none, countries: { France: true } }
      expect(gameBadges({ rounds: [round(1), round(1), round(1)], total: 3, countries: ['France', null, 'Antarctica'] }, saved).countries).toEqual([])
    })
    test.each([[24, 'bronze'], [49, 'silver'], [99, 'gold'], [211, 'platinum']])('one more after %i earns %s', (before, tier) => {
      const earlier = Object.fromEntries(['bronze', 'silver', 'gold'].slice(0, ['bronze', 'silver', 'gold', 'platinum'].indexOf(tier)).map((t) => [`countries-${t}`, 1]))
      const saved = { ...none, badges: earlier, countries: seenAll(before) }
      expect(gameBadges({ rounds: [round(1)], total: 1, countries: [names[before]] }, saved).badges).toEqual([`countries-${tier}`])
      expect(gameBadges({ rounds: [round(1)], total: 1, countries: [names[0]] }, saved).badges).toEqual([]) // not a new one
    })
    test('levels missed on the way are given together', () => {
      expect(gameBadges({ rounds: [round(1)], total: 1, countries: [names[50]] }, { ...none, countries: seenAll(50) }).badges)
        .toEqual(['countries-bronze', 'countries-silver'])
    })
  })
  describe('right guesses, the same country as often as you like', () => {
    const game = (countries, code = 'NEW22') => ({ code, rounds: countries.map(() => round(1)), total: 1, countries })
    const saved = (n, more) => ({ ...none, right: { OLD22: n }, ...more })
    test('each round pinned in the right country adds one', () =>
      expect(gameBadges(game(['France', 'France', null, 'Peru']), none).right).toBe(3))
    test.each([[49, 'bronze'], [199, 'silver'], [499, 'gold'], [999, 'platinum']])('one more after %i earns %s', (before, tier) => {
      const earlier = Object.fromEntries(['bronze', 'silver', 'gold'].slice(0, ['bronze', 'silver', 'gold', 'platinum'].indexOf(tier)).map((t) => [`right-${t}`, 1]))
      expect(gameBadges(game(['France']), saved(before, { badges: earlier })).badges).toEqual([`right-${tier}`])
      expect(gameBadges(game(['France']), saved(before - 1, { badges: earlier })).badges).toEqual([])
    })
    test('opening the same finished board again does not count it twice', () =>
      expect(gameBadges(game(['France'], 'OLD22'), saved(49)).badges).toEqual([]))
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

describe('the two badges with levels', () => {
  const [right, countries] = TRACKS
  test('their levels', () => {
    expect(right.tiers.map((t) => [t.id, t.at])).toEqual([['right-bronze', 50], ['right-silver', 200], ['right-gold', 500], ['right-platinum', 1000]])
    expect(countries.tiers.map((t) => [t.id, t.at])).toEqual([['countries-bronze', 25], ['countries-silver', 50], ['countries-gold', 100], ['countries-platinum', 212]])
  })
  test('where a player is: their count, their level and the next', () => {
    expect(trackLevel(right, {})).toMatchObject({ count: 0, tier: undefined, next: { level: 'Bronze', at: 50 } })
    expect(trackLevel(right, { right: { A: 50, B: 7 }, badges: { 'right-bronze': 1 } })).toMatchObject({ count: 57, tier: { level: 'Bronze' }, next: { level: 'Silver', at: 200 } })
    const all = Object.fromEntries(right.tiers.map((t) => [t.id, 1]))
    expect(trackLevel(right, { right: { A: 1001 }, badges: all })).toMatchObject({ count: 1001, tier: { level: 'Platinum' }, next: undefined })
    expect(trackLevel(countries, { countries: { France: true, Atlantis: true } }).count).toBe(1)
  })
})

test('every badge has an icon, a name and what it takes', () => {
  expect(BADGES.map((b) => b.id)).toEqual(['first-win', 'five-wins', 'spot-on', 'perfect', 'streak-7', 'streak-30'])
  expect(ALL_BADGES.map((b) => b.id)).toEqual([...BADGES, ...TRACKS.flatMap((t) => t.tiers)].map((b) => b.id))
  for (const b of ALL_BADGES) expect(b).toMatchObject({ id: expect.any(String), icon: expect.any(String), name: expect.any(String) })
  expect(ALL_BADGES.find((b) => b.id === 'right-silver').name).toBe('Right guesses: Silver')
})
