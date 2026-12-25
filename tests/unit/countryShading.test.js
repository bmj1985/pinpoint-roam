import { beforeEach, describe, expect, test, vi } from 'vitest'
import { greyCountryAt, shadeUnplayableCountries } from '../../src/lib/countryShading'
import { contains, loadPickArea, makePlace, randomPointInPlace } from '../../src/lib/pickAreas'
import { serveOutlines } from '../support/outlines'

beforeEach(serveOutlines)

const CHAD = { lat: 15, lng: 19 }
const KENYA = { lat: 0, lng: 37.5 }
const TANZANIA = { lat: -6, lng: 35 }
const CHINA = { lat: 35, lng: 105 }
const MID_ATLANTIC = { lat: 30, lng: -40 }

describe('a click on the guess map', () => {
  test('in a grey country names the country', async () => {
    expect(await greyCountryAt(CHAD, { region: 'world', movement: 'move' })).toBe('Chad')
  })
  test('in a playable country is allowed', async () => {
    expect(await greyCountryAt(KENYA, { region: 'world', movement: 'move' })).toBeNull()
  })
  test('in open water is allowed, so coastal guesses still count', async () => {
    expect(await greyCountryAt(MID_ATLANTIC, { region: 'world', movement: 'move' })).toBeNull()
    expect(await greyCountryAt({ lat: 55.73, lng: -5.73 }, { region: 'world', movement: 'move' })).toBeNull() // off Kintyre
  })
  test('follows the mode: No move opens up more countries', async () => {
    expect(await greyCountryAt(CHINA, { region: 'world', movement: 'move' })).toBe('China')
    expect(await greyCountryAt(CHINA, { region: 'world', movement: 'none' })).toBeNull()
  })
  test('in a country dropped from Move around is only allowed in a game that already has a place there', async () => {
    const [world, spots] = [{ region: 'world', movement: 'move' }, [KENYA, { panoId: 'P', lat: -3.4, lng: 36.7 }]] // Arusha
    expect(await greyCountryAt(TANZANIA, { ...world, spots: [KENYA] })).toBe('Tanzania')
    expect(await greyCountryAt(TANZANIA, { ...world, spots })).toBeNull()
    expect(await greyCountryAt(CHAD, { ...world, spots })).toBe('Chad')
    expect(await greyCountryAt(TANZANIA, world)).toBe('Tanzania') // the next game is unaffected
  })
  test('follows the region', async () => {
    expect(await greyCountryAt({ lat: 39.5, lng: -105 }, { region: 'usa', movement: 'move' })).toBeNull() // Colorado
    expect(await greyCountryAt({ lat: 55, lng: -105 }, { region: 'usa', movement: 'move' })).toBe('Canada')
    expect(await greyCountryAt({ lat: 51, lng: 10 }, { region: 'europe', movement: 'move' })).toBeNull() // Germany
    expect(await greyCountryAt({ lat: 32, lng: -6 }, { region: 'europe', movement: 'move' })).toBe('Morocco')
    expect(await greyCountryAt({ lat: 46, lng: 2 }, { region: 'africa', movement: 'move' })).toBe('France')
    expect(await greyCountryAt(KENYA, { region: 'asia', movement: 'move' })).toBe('Kenya')
  })
  test('famous places grey nothing out: the landmarks are all over the world', async () => {
    expect(await greyCountryAt(CHAD, { region: 'famous', movement: 'move' })).toBeNull()
    expect(await greyCountryAt(CHINA, { region: 'famous', movement: 'none' })).toBeNull()
    expect(await shadeUnplayableCountries({}, { region: 'famous', movement: 'none' })).toBeNull()
  })
  test('works across the date line', async () => {
    expect(await greyCountryAt({ lat: 66, lng: -175 }, { region: 'world', movement: 'move' })).toBeNull() // Russia's far east
    expect(await greyCountryAt({ lat: 66, lng: -175 }, { region: 'usa', movement: 'move' })).toBe('Russia')
  })
  test('on Antarctica is allowed, as it is never shaded', async () => {
    expect(await greyCountryAt({ lat: -80, lng: 0 }, { region: 'world', movement: 'move' })).toBeNull()
  })
})

// Spots inside in-play countries, close to a border, that the old rough
// outlines greyed over as part of the neighbour.
describe('near a border', () => {
  test.each([
    ['Rwanda, by the Congo border', { lat: -1.986, lng: 29.241 }],
    ['Rwanda, by the Burundi border', { lat: -2.735, lng: 29.767 }],
    ['Tunisia, by the Libya border', { lat: 30.306, lng: 9.576 }],
    ['Thailand, by the Myanmar border', { lat: 13.799, lng: 99.091 }],
    ['South Korea, by the North Korea border', { lat: 37.992, lng: 126.762 }],
    ['Senegal, by the Gambia', { lat: 13.553, lng: -14.239 }],
    ['Uganda, by the Congo border', { lat: 0.047, lng: 29.725 }],
  ])('a spot in %s takes a pin', async (_, point) => {
    expect(await greyCountryAt(point, { region: 'world', movement: 'move' })).toBeNull()
  })
  test('a click just over the line, within a few km of an in-play country, still takes a pin', async () => {
    // About 3 km into Burundi, south of Rwanda.
    expect(await greyCountryAt({ lat: -2.57, lng: 29.9 }, { region: 'world', movement: 'move' })).toBeNull()
    // About 3 km into Canada, north of Montana, in the USA region.
    expect(await greyCountryAt({ lat: 49.03, lng: -110 }, { region: 'usa', movement: 'move' })).toBeNull()
  })
  test('well over the line is still grey', async () => {
    expect(await greyCountryAt({ lat: -3.4, lng: 29.9 }, { region: 'world', movement: 'move' })).toBe('Burundi')
    expect(await greyCountryAt({ lat: 49.5, lng: -110 }, { region: 'usa', movement: 'move' })).toBe('Canada')
  })
  test('Réunion takes a pin in Africa, though the rest of France is grey', async () => {
    expect(await greyCountryAt({ lat: -21.1, lng: 55.5 }, { region: 'africa', movement: 'move' })).toBeNull()
    expect(await greyCountryAt({ lat: 46, lng: 2 }, { region: 'africa', movement: 'move' })).toBe('France')
  })
  test.each(['world', 'europe', 'africa', 'asia', 'usa'])('no spot the game can pick in %s is ever blocked', async (region) => {
    let seed = 1
    vi.spyOn(Math, 'random').mockImplementation(() => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646)
    for (const movement of ['move', 'none']) {
      const { places } = await loadPickArea(region, movement)
      const blocked = []
      for (const place of places)
        for (let i = 0; i < 40; i++) {
          const point = randomPointInPlace(place)
          const grey = await greyCountryAt(point, { region, movement })
          if (grey) blocked.push(`${place.name} at ${point.lat.toFixed(3)},${point.lng.toFixed(3)} as ${grey}`)
        }
      expect(blocked).toEqual([])
    }
  })
})

describe('the grey shading', () => {
  const fakeMap = () => ({ data: { addGeoJson: vi.fn(), setStyle: vi.fn() } })
  const drawn = async (region) => {
    const map = fakeMap()
    await shadeUnplayableCountries(map, { region, movement: 'move' })
    return map.data.addGeoJson.mock.calls[0][0].features
  }
  test('follows the real borders: no grey over in-play land by a border', async () => {
    const shapes = (await drawn('world')).map((f) => makePlace(f.properties.name, f.geometry.coordinates))
    for (const point of [{ lat: -1.986, lng: 29.241 }, { lat: 30.306, lng: 9.576 }, { lat: 13.799, lng: 99.091 }])
      expect(shapes.filter((s) => contains(s, point)).map((s) => s.name)).toEqual([])
    expect(shapes.filter((s) => contains(s, { lat: -3.4, lng: 29.9 })).map((s) => s.name)).toEqual(['Burundi'])
  })
  test('keeps every longitude on the map, -180° to 180°', async () => {
    const lngs = (await drawn('usa')).flatMap((f) => f.geometry.coordinates.flat(2).map(([lng]) => lng))
    expect(Math.min(...lngs)).toBeGreaterThanOrEqual(-180)
    expect(Math.max(...lngs)).toBeLessThanOrEqual(180)
  })
  test("leaves Réunion clear in Africa, and greys the rest of France", async () => {
    const france = (await drawn('africa')).find((f) => f.properties.name === 'France')
    const polys = france.geometry.coordinates
    const near = (lat, lng) => polys.some((p) => p[0].some(([x, y]) => Math.abs(x - lng) < 0.5 && Math.abs(y - lat) < 0.5))
    expect(near(46, 2) || polys.some((p) => p[0].some(([x, y]) => x > -5 && x < 8 && y > 42 && y < 51))).toBe(true)
    expect(near(-21.1, 55.5)).toBe(false)
  })
})

