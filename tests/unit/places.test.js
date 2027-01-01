import { beforeEach, describe, expect, test, vi } from 'vitest'
import { PICK_AREAS, pickAreaConfig } from '../../src/lib/pickAreas'
import { comparePlaces, countryFound, namePlaces, preparePlaces } from '../../src/lib/places'
import { playable, shadeUnplayableCountries } from '../../src/lib/countryShading'
import { randomPointIn, REGIONS } from '../../src/lib/regions'
import { serveOutlines } from '../support/outlines'

beforeEach(serveOutlines)

const at = (lat, lng) => ({ lat, lng })
const COLUMBUS = at(40, -83)
const result = (rightContinent, rightCountry) => ({ rightContinent, rightCountry })

describe('the country a round counts for on the country badges', () => {
  test.each([
    ['a pin in the same country', at(34, -118), COLUMBUS, 'United States of America'],
    ['a pin in the country next door', at(45, -78), COLUMBUS, null],
    ['a pin at sea', at(40, -40), COLUMBUS, null],
    ['Paris for French Guiana', at(48.8, 2.3), at(4, -53), null],
    ['no pin, as time ran out', { timedOut: true, score: 0 }, COLUMBUS, null],
    ['an answer at sea', COLUMBUS, at(40, -40), null],
    ['the edge of Rwanda, which the rough outlines put in Tanzania', at(-1.95, 30.06), at(-2.3041, 30.8407), 'Rwanda'],
    ['Tanzania for the edge of Rwanda', at(-3, 33), at(-2.3041, 30.8407), null],
  ])('%s', async (_, guess, answer, expected) => expect(await countryFound(guess, answer)).toBe(expected))
})

describe('the places named after a round', () => {
  test.each([
    ['the wrong country', 'world', at(40.4, -3.7), COLUMBUS, { answer: 'United States of America', guess: 'Spain', right: false }],
    ['the right country', 'world', at(34, -118), COLUMBUS, { answer: 'United States of America', guess: 'United States of America', right: true }],
    ['a pin at sea', 'world', at(40, -40), COLUMBUS, { answer: 'United States of America', guess: '', right: false }],
    ['no pin, as time ran out', 'world', null, COLUMBUS, { answer: 'United States of America', guess: '', right: false }],
    ['shortened names in full', 'world', at(-3, 23), at(44, 18), { answer: 'Bosnia and Herzegovina', guess: 'Democratic Republic of the Congo', right: false }],
    ['a far part of a country', 'world', at(48.8, 2.3), at(4, -53), { answer: 'France (South America)', guess: 'France', right: false }],
    ['the exact country at a border', 'world', at(-1.95, 30.06), at(-2.3041, 30.8407), { answer: 'Rwanda', guess: 'Rwanda', right: true }],
    ['Macao, too small for a wide look around', 'world', at(39.9, 116.4), at(22.2084, 113.5368), { answer: 'Macao', guess: 'China', right: false }],
    ['the wrong state', 'usa', at(34, -118), COLUMBUS, { answer: 'Ohio', guess: 'California', right: false }],
    ['the right state', 'usa', at(41, -82.5), COLUMBUS, { answer: 'Ohio', guess: 'Ohio', right: true }],
    ['a pin over the border from the states', 'usa', at(45, -78), COLUMBUS, { answer: 'Ohio', guess: 'Canada', right: false }],
    ['an answer at sea', 'world', COLUMBUS, at(40, -40), null],
  ])('%s', async (_, region, guess, answer, expected) => expect(await namePlaces(region, guess, answer)).toEqual(expected))
})

describe('the right country and continent', () => {
  test.each([
    ['another city in the country', at(34, -118), COLUMBUS, result(true, true)],
    ['Hawaii for the mainland', at(19.6, -155.5), COLUMBUS, result(true, true)],
    ['a neighbouring country', at(45, -78), COLUMBUS, result(true, false)],
    ['another continent', at(40.4, -3.7), COLUMBUS, result(false, false)],
    ['the sea just off the coast', at(39, -73.5), COLUMBUS, result(true, false)],
    ['the middle of the ocean', at(40, -40), COLUMBUS, result(false, false)],
    ['Siberia for Moscow', at(55, 83), at(55.7, 37.6), result(false, true)],
    ['Paris for French Guiana', at(48.8, 2.3), at(4, -53), result(false, false)],
    ['Turkey for Greece, as Turkey is on both continents', at(39, 35), at(39, 22), result(true, false)],
    ['Turkey for Iran', at(39, 35), at(33, 53), result(true, false)],
  ])('%s', async (_, guess, answer, expected) => expect(await comparePlaces('world', guess, answer)).toEqual(expected))

  test('the continent only counts in World', async () =>
    expect(await comparePlaces('europe', at(48.8, 2.3), at(45, 3))).toEqual(result(false, true)))
  test("an answer that isn't on land says nothing, so it costs no points", async () => {
    expect(await comparePlaces('world', COLUMBUS, at(40, -40))).toEqual({})
    expect(await comparePlaces('usa', COLUMBUS, at(40, -40))).toEqual({})
  })
})

describe('the right state, in the United States', () => {
  beforeEach(() => preparePlaces('usa'))
  test.each([
    ['same state', at(41, -82.5), true],
    ['next state', at(40.4, -80), false],
    ['over the border in Canada', at(43, -81), false],
  ])('%s', async (_, guess, right) => expect(await comparePlaces('usa', guess, COLUMBUS)).toEqual(result(false, right)))
})

describe('countries greyed out on the guess map', () => {
  const clear = (name, region, movement) => playable({ properties: { name } }, region, movement)
  test.each([
    ['France', 'world', 'move', true], ['China', 'world', 'move', false], ['China', 'world', 'none', true],
    ['France', 'europe', 'move', true], ['Japan', 'europe', 'move', false], ['Belarus', 'europe', 'none', true],
    ['France', 'africa', 'move', false], // only Réunion and Mayotte are in play there
    ['United States of America', 'usa', 'move', true], ['Canada', 'usa', 'none', false],
  ])('%s, in %s with movement "%s": clear is %s', (name, region, movement, expected) => expect(clear(name, region, movement)).toBe(expected))

  const fakeMap = () => ({ data: { addGeoJson: vi.fn(), setStyle: vi.fn() } })
  test('the map greys exactly the others, apart from Antarctica, and lets clicks through', async () => {
    const map = fakeMap()
    await shadeUnplayableCountries(map, { region: 'asia' })
    const names = map.data.addGeoJson.mock.calls[0][0].features.map((f) => f.properties.name)
    expect(names).toContain('France')
    expect(names).not.toContain('Japan')
    expect(names).not.toContain('Antarctica')
    expect(map.data.setStyle.mock.calls[0][0].clickable).toBe(false)
  })
  test('nothing is drawn if the map has moved on', async () => {
    const map = fakeMap()
    await shadeUnplayableCountries(map, {}, () => false)
    expect(map.data.addGeoJson).not.toHaveBeenCalled()
  })
})

describe('regions', () => {
  /** Famous places come from a list of landmarks instead. */
  const randomRegions = Object.keys(REGIONS).filter((r) => r !== 'famous')
  test('every region on offer has its own places, and unknown ones fall back to World', () => {
    expect(randomRegions.sort()).toEqual(Object.keys(PICK_AREAS).sort())
    expect(pickAreaConfig('atlantis', 'move')).toBe(PICK_AREAS.world)
  })
  test('every country listed is one the outlines know', async () => {
    const known = new Set((await (await fetch('/geo/countries.json')).json()).map((c) => c.name))
    for (const region of Object.keys(PICK_AREAS)) {
      const names = pickAreaConfig(region, 'none').names ?? []
      expect([...names].filter((n) => !known.has(n))).toEqual([])
    }
  })
  test('without outlines, points come from boxes, by weight', () => {
    const random = vi.spyOn(Math, 'random')
    for (const region of [...randomRegions, 'atlantis']) {
      const { boxes } = REGIONS[region] ?? REGIONS.world
      for (const roll of [0, 0.5, 0.9999]) {
        random.mockReturnValue(roll)
        const { lat, lng } = randomPointIn(region)
        expect(boxes.some(({ box: [s, w, n, e] }) => lat >= s - 1e-9 && lat <= n + 1e-9 && lng >= w && lng <= e)).toBe(true)
      }
    }
    random.mockReset().mockReturnValueOnce(7.5 / 12).mockReturnValue(0.5) // past Western Europe (5) and the British Isles (2)
    expect(randomPointIn('europe').lng).toBe(17.5) // the middle of the Nordics
  })
})

describe('the country a place is in, for the country badges', () => {
  test.each([
    [at(40, -83), 'United States of America'],
    [at(48.85, 2.35), 'France'],
    [at(-33.9, 151.2), 'Australia'],
    [at(17.12, -61.85), 'Antigua and Barb.'],
    [at(0, -150), null],
  ])('%j', async (point, country) => {
    expect(await countryFound(point, point)).toBe(country)
  })
})
