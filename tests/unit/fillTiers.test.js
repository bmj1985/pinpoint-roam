import { beforeEach, describe, expect, test } from 'vitest'
import { fillTiers } from '../../scripts/fill-tiers.mjs'
import * as badges from '../../src/lib/badges'
import { countryFound } from '../../src/lib/places'
import { serveOutlines } from '../support/outlines'

beforeEach(serveOutlines)

const PARIS = { lat: 48.85, lng: 2.35 }
const LIMA = { lat: -12.05, lng: -77.04 }
const LYON = { lat: 45.76, lng: 4.84 }
const BERLIN = { lat: 52.5, lng: 13.4 }
const lib = { ...badges, countryFound }
const game = (locations, rounds, finishedAt = 1) => ({ locations, results: { me: { rounds, finishedAt } } })
const named = { ...lib, countryFound: async (guess) => guess.name ?? null } // stands in for the outlines
const games = (...lists) => Object.fromEntries(lists.map((names, i) => {
  const rounds = names.map((name) => ({ name }))
  return [`GAME${i + 2}`, game(rounds, rounds, (i + 1) * 100)]
}))

describe('counting challenges finished before the levels existed', () => {
  test('saves right guesses per challenge and the countries they were in', async () => {
    const challenges = { A: game([PARIS, PARIS, LIMA], [LYON, PARIS, BERLIN]), B: game([LIMA], [{ timedOut: true, score: 0 }]) }
    expect(await fillTiers({ challenges, players: null }, lib)).toEqual({ 'players/me/right/A': 2, 'players/me/countries/France': true })
  })
  test('saves close guesses per challenge, and gives no badge without levels', async () => {
    const rounds = [0.1, 30, 900].map((distanceKm) => ({ ...BERLIN, distanceKm }))
    expect(await fillTiers({ challenges: { A: game([PARIS, PARIS, PARIS], rounds) }, players: {} }, lib)).toEqual({
      'players/me/close/A/mi1': 1, 'players/me/close/A/mi10': 1, 'players/me/close/A/mi25': 2, 'players/me/close/A/mi50': 2, 'players/me/close/A/mi100': 2,
    })
  })
  test('an unfinished game does not count, and no games is fine', async () => {
    expect(await fillTiers({ challenges: { A: game([PARIS], [PARIS], null) }, players: {} }, lib)).toEqual({})
    expect(await fillTiers({ challenges: null, players: null }, lib)).toEqual({})
  })
  test('leaves what is saved alone, so running it again changes nothing', async () => {
    const challenges = games(['France', 'Peru'])
    challenges.GAME2.results.me.rounds[0].distanceKm = 100
    const players = { me: { right: { GAME2: 2 }, close: { GAME2: { mi100: 1 } }, countries: { France: true, Peru: true, Chile: true } } }
    expect(await fillTiers({ challenges, players }, named)).toEqual({})
  })
  test('gives each level, dated by the game that reached it, oldest first', async () => {
    const france = (n) => Array(n).fill('France')
    const { GAME2, GAME3, GAME4 } = games(france(30), france(20), france(150))
    const changes = await fillTiers({ challenges: { GAME4, GAME3, GAME2 }, players: {} }, named)
    expect(changes).toMatchObject({ 'players/me/badges/right-bronze': 200, 'players/me/badges/right-silver': 300 })
    expect(changes).not.toHaveProperty('players/me/badges/right-gold')
  })
  test('countries saved from challenges since deleted count towards a level', async () => {
    const names = [...badges.PICKABLE_COUNTRIES]
    const countries = Object.fromEntries(names.slice(0, 24).map((n) => [badges.countryKey(n), true]))
    const run = (saved) => fillTiers({ challenges: games([names[24]]), players: { me: saved } }, named)
    expect(await run({ countries })).toHaveProperty('players/me/badges/countries-bronze', 100)
    expect(await run({ countries, badges: { 'countries-bronze': 5 } })).not.toHaveProperty('players/me/badges/countries-bronze')
  })
})
