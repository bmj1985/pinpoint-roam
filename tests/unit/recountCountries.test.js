import { beforeEach, describe, expect, test } from 'vitest'
import { recount } from '../../scripts/recount-countries.mjs'
import * as badges from '../../src/lib/badges'
import { countryFound } from '../../src/lib/places'
import { serveOutlines } from '../support/outlines'

beforeEach(serveOutlines)

const PARIS = { lat: 48.85, lng: 2.35 }
const LIMA = { lat: -12.05, lng: -77.04 }
const ST_JOHNS = { lat: 17.12, lng: -61.85 }
const LYON = { lat: 45.76, lng: 4.84 }
const BERLIN = { lat: 52.5, lng: 13.4 }
const lib = { ...badges, countryFound }
const game = (locations, rounds, finishedAt = 1) => ({ locations, results: { me: { rounds, finishedAt } } })

describe('recounting saved countries under the rule that the pin must be in the right one', () => {
  test('takes off countries no saved guess was in, and keeps the rest', async () => {
    const challenges = { A: game([PARIS, LIMA, ST_JOHNS], [LYON, BERLIN, { timedOut: true, score: 0 }]) }
    const players = { me: { countries: { France: true, Peru: true, 'Antigua and Barb%2E': true }, streak: { count: 3 } } }
    expect(await recount({ challenges, players }, lib)).toEqual({
      'players/me/countries/Peru': null, 'players/me/countries/Antigua and Barb%2E': null,
    })
  })
  test('one right guess in any finished game keeps a country; an unfinished game does not count', async () => {
    const players = { me: { countries: { France: true, Peru: true } } }
    const challenges = { A: game([PARIS], [BERLIN]), B: game([PARIS], { 0: LYON }), C: game([LIMA], [LIMA], null) }
    expect(await recount({ challenges, players }, lib)).toEqual({ 'players/me/countries/Peru': null })
  })
  test("only takes away: a country that wasn't saved isn't added, and other players' guesses don't count", async () => {
    const challenges = { A: game([PARIS, LIMA], [LYON, LIMA]) }
    expect(await recount({ challenges, players: { me: { countries: { France: true } }, luke: { countries: { France: true } } } }, lib))
      .toEqual({ 'players/luke/countries/France': null })
    expect(await recount({ challenges: null, players: null }, lib)).toEqual({})
  })
  test('country badges go when too few countries are left, and no other badge does', async () => {
    const names = [...badges.PICKABLE_COUNTRIES].filter((n) => n !== 'France').slice(0, 49)
    const countries = Object.fromEntries(['France', ...names].map((n) => [badges.countryKey(n), true]))
    const saved = { countries, badges: { 'countries-50': 1, 'spot-on': 1 } }
    const found = async (guess) => guess.name // stands in for the outlines
    const rounds = [...names, 'France'].map((name) => ({ name }))
    const run = (list) => recount({ challenges: { A: game(list, list) }, players: { me: saved } }, { ...lib, countryFound: found })
    expect(await run(rounds)).toEqual({})
    expect(await run(rounds.slice(0, 49))).toEqual({ 'players/me/countries/France': null, 'players/me/badges/countries-50': null })
  })
})
