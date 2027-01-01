import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { countryAt, loadOutlines } from '../../src/lib/pickAreas'
import { EVEN_ODDS_SINCE, expectedCountries, loadPicks, summarisePicks, worldSizes } from '../../src/lib/pickStats'
import { fullCountryName } from '../../src/lib/places'
import { pickKey } from '../../src/lib/usage'
import { serveOutlines } from '../support/outlines'

beforeEach(serveOutlines)

const HOUR = 3_600_000
const NOW = Date.parse('2026-12-23T20:00:00Z')
const at = (lat, lng) => ({ lat, lng })
const OHIO = at(40, -83)
const MADRID = at(40.4, -3.7)

describe('the country of a place', () => {
  test.each([
    ['deep inside one', OHIO, 'United States of America'],
    ['a tiny country, by its exact borders', at(43.7396, 7.4270), 'Monaco'],
    ['just outside it', at(43.7102, 7.2620), 'France'],
    ['a city its neighbour surrounds', at(22.3193, 114.1694), 'Hong Kong'],
    ['Macao, which the exact borders of China take in', at(22.2055, 113.5516), 'Macao'],
    ['Macao, too small for a wide look around', at(22.2084, 113.5368), 'Macao'],
    ['one side of a border river', at(47.5596, 7.5886), 'Switzerland'],
    ['the other side', at(47.6150, 7.6640), 'Germany'],
    ['out at sea', at(40, -40), null],
  ])('%s', async (_, position, country) => expect(await countryAt(position)).toBe(country))
})

test('every country has its own counter, which the database takes', async () => {
  const { stats } = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8')).rules
  const allowed = new RegExp(stats.daily.$date.$key['.write'].match(/\$key\.matches\(\/(.*?)\/\)/)[1])
  const names = (await loadOutlines('countries')).map((c) => c.name)
  const keys = names.map((name) => pickKey({ region: 'famous', movement: 'none' }, name))
  expect(new Set(keys).size).toBe(names.length)
  expect(keys.filter((k) => !allowed.test(k) || k.length > 43)).toEqual([])
})

const challenge = (change) => ({
  createdAt: NOW - 30 * HOUR, closesAt: NOW - HOUR, settings: { region: 'world', movement: 'move' }, locations: [OHIO, MADRID, OHIO],
  results: { ana: { rounds: [{ score: 4000 }, { score: 1000 }] }, bo: { rounds: [{ score: 2000 }] } }, ...change,
})
const load = (data, soloPlaces = {}) => loadPicks(data, soloPlaces, 'me', NOW)

describe('the places counted', () => {
  test('are those of rounds someone played, with every play and score', async () => {
    expect(await load({ challenges: { A: challenge() } })).toMatchObject([
      { country: 'United States of America', day: '2026-12-22', places: 1, rounds: 2, points: 6000 },
      { country: 'Spain', places: 1, rounds: 1, points: 1000 },
    ])
    expect(await load({ challenges: { A: challenge({ results: undefined }) } })).toEqual([])
    expect(await load({ challenges: null, solo: null, daily: null })).toEqual([])
  })
  test('leave out an open challenge until the owner has finished it', async () => {
    const open = challenge({ closesAt: NOW + HOUR })
    expect(await load({ challenges: { A: open } })).toEqual([])
    const started = { ...open, results: { ...open.results, me: { rounds: [{ score: 1 }] } } }
    expect(await load({ challenges: { A: started } })).toEqual([])
    const finished = { ...open, results: { ...open.results, me: { finishedAt: 1, rounds: [{ score: 1 }] } } }
    expect(await load({ challenges: { A: finished } })).toHaveLength(2)
  })
  test('include "Your daily", on the same terms', async () => {
    const places = (ago) => ({ D: { opensAt: NOW - ago * HOUR, locations: [OHIO, MADRID] } })
    const solo = { ana: { D: { rounds: [{ score: 10 }] } }, bo: { D: { rounds: [{ score: 30 }] }, X: {} } }
    expect(await load({ solo }, places(49))).toMatchObject([{ country: 'United States of America', region: 'world', places: 1, rounds: 2, points: 40 }])
    expect(await load({ solo }, places(47))).toEqual([])
    expect(await load({ solo: { ...solo, me: { D: { finishedAt: 1, rounds: [{ score: 1 }, { score: 1 }] } } } }, places(1))).toHaveLength(2)
    expect(await load({ solo }, { D: null })).toEqual([]) // couldn't be read
  })
  test('include single player rounds from their counters, without scores', async () => {
    const daily = { '2026-12-23': { visits: 4, 'pick-world-none-CotedIvoire': 3, 'pick-world-move-Nowhere': 1 } }
    expect(await load({ daily })).toMatchObject([
      { country: "Côte d'Ivoire", day: '2026-12-23', region: 'world', movement: 'none', places: 3, rounds: 3, scored: 0 },
    ])
  })
})

describe('the summary', () => {
  const pick = (country, change) => ({ country, day: '2026-12-22', at: NOW, region: 'world', movement: 'move', places: 1, rounds: 2, scored: 2, points: 3000, ...change })
  const sizes = { move: 110, none: 200 }
  test('adds up each country, most places first', () => {
    const single = { places: 2, rounds: 2, scored: 0, points: 0 }
    const picks = [pick('Spain'), pick('Macedonia', single), pick('Spain', { ...single, places: 3, rounds: 3 }), pick('Peru', { day: '2026-12-01' })]
    expect(summarisePicks(picks, sizes, 7, NOW)).toMatchObject({
      places: 6, rounds: 7,
      countries: [
        { name: 'Spain', places: 4, rounds: 5, average: 1500 },
        { name: 'North Macedonia', places: 2, rounds: 2, average: null },
      ],
    })
    expect(summarisePicks(picks, sizes, 0, NOW).countries).toHaveLength(3)
  })
  test('compares only World places picked with even odds', () => {
    const picks = [pick('Spain'), pick('Spain'), pick('Peru', { at: EVEN_ODDS_SINCE - 1 }), pick('Italy', { region: 'europe' }), pick('Chad', { movement: 'none' })]
    expect(summarisePicks(picks, sizes, 0, NOW).world).toEqual([
      { label: 'Move around', places: 2, size: 110, different: 1, expected: 2 },
      { label: 'No move', places: 1, size: 200, different: 1, expected: 1 },
    ])
  })
  test('expects as many different countries as chance gives', () => {
    expect(expectedCountries(1, 110)).toBeCloseTo(1)
    expect(expectedCountries(143, 110)).toBeCloseTo(80.2, 1)
  })
  test('knows how many countries World has', async () => {
    const { move, none } = await worldSizes()
    expect(move).toBe(115)
    expect(none).toBeGreaterThan(move)
  })
  test('gives names in full', () => expect(fullCountryName('Bosnia and Herz.')).toBe('Bosnia and Herzegovina'))
})
