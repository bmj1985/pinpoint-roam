import { describe, expect, test } from 'vitest'
import { badgeDates } from '../../scripts/date-badges.mjs'
import * as badges from '../../src/lib/badges'

const lib = { ...badges, countryFound: async (guess) => guess.name ?? null } // stands in for the outlines
const far = { distanceKm: 900, score: 100 }
const near = { distanceKm: 0.1, score: 5000 }
const game = (finishedAt, rounds = [far], more = {}) => ({
  closesAt: 9000, locations: rounds.map(() => ({})), results: { me: { finishedAt, rounds, total: rounds.reduce((s, r) => s + r.score, 0) } }, ...more,
})
const run = (challenges, me, checks) => badgeDates({ challenges, players: { me }, checks }, lib)
const dates = async (...args) => (await run(...args)).changes

describe('dating saved badges by the game that earned them', () => {
  test('First win: when the first game won was played, not when the board was opened or closed', async () =>
    expect(await dates({ A: game(700), B: game(300), C: game(100) }, { badges: { 'first-win': 9999 }, wins: { A: 3, B: 2 } }))
      .toEqual({ 'players/me/badges/first-win': 300 }))
  test('Wins: the game that made it five with 3 or more players', async () => {
    const wins = { A: 3, B: 2, C: 3, D: 4, E: 3, F: 3, G: 3 }
    const challenges = Object.fromEntries(Object.keys(wins).map((code, i) => [code, game((i + 1) * 100)]))
    expect(await dates(challenges, { badges: { 'wins-bronze': 9999 }, wins })).toEqual({ 'players/me/badges/wins-bronze': 600 })
  })
  test('Spot on and Perfect game: the first game that did it', async () =>
    expect(await dates({ A: game(200, Array(5).fill(near)), B: game(100, [near]), C: game(50) }, { badges: { 'spot-on': 9999, perfect: 9999 } }))
      .toEqual({ 'players/me/badges/spot-on': 100, 'players/me/badges/perfect': 200 }))
  test('right and close guesses: the game that reached the level, by what is saved for each', async () =>
    expect(await dates({ A: game(300), B: game(100), C: game(200) }, {
      badges: { 'right-bronze': 9999, 'close-10-bronze': 9999 }, right: { A: 9, B: 30, C: 20 }, close: { A: { mi10: 6 }, B: { mi10: 6 } },
    })).toEqual({ 'players/me/badges/right-bronze': 200, 'players/me/badges/close-10-bronze': 300 }))
  test('different countries: the game with the 25th', async () => {
    const names = [...badges.PICKABLE_COUNTRIES].slice(0, 26)
    const rounds = (from, to) => names.slice(from, to).map((name) => ({ ...far, name }))
    const countries = Object.fromEntries(names.map((n) => [badges.countryKey(n), true]))
    expect(await dates({ A: game(300, rounds(25, 26)), B: game(100, rounds(0, 20)), C: game(200, rounds(15, 25)) }, { badges: { 'countries-bronze': 9999 }, countries }))
      .toEqual({ 'players/me/badges/countries-bronze': 200 })
  })
  test('never adds a badge, and changes nothing that is right already', async () =>
    expect(await dates({ A: game(100, [near]) }, { badges: { 'spot-on': 100 }, wins: { A: 2 } })).toEqual({}))
  test('leaves a date it cannot work out, and says so', async () => {
    const { changes, unknown } = await run({ A: game(100) }, { badges: { 'first-win': 5, 'streak-7': 6 }, wins: { GONE2: 2 } })
    expect(changes).toEqual({})
    expect(unknown).toEqual(['players/me/badges/first-win', 'players/me/badges/streak-7'])
  })
  test('a level that a deleted game counts toward is left too, unless the games left reach it alone', async () => {
    const saved = { badges: { 'right-bronze': 9999 }, right: { GONE2: 5, A: 48, B: 1 } }
    expect((await run({ A: game(100), B: game(200) }, saved)).unknown).toEqual(['players/me/badges/right-bronze'])
  })
  test('without a finish time: when the last guess was made, else when the challenge closed', async () => {
    const A = game(null, [near, near])
    expect(await dates({ A }, { badges: { 'spot-on': 9999 } }, { A: { me: [{ guessedAt: 100 }, { guessedAt: 400 }] } })).toEqual({ 'players/me/badges/spot-on': 400 })
    expect(await dates({ A }, { badges: { 'spot-on': 9999 } })).toEqual({ 'players/me/badges/spot-on': 9000 })
  })
})
