import { beforeEach, describe, expect, test, vi } from 'vitest'
import { greyPlaceIds } from '../../src/lib/googleBorders'
import { flashCountry, greyAtClick, greyAtMapClick, shadeUnplayableCountries } from '../../src/lib/countryShading'
import { serveOutlines } from '../support/outlines'
import { contains } from '../../src/lib/pickAreas'

beforeEach(serveOutlines)

const TABLE = {
  France: { id: 'fr', name: 'France' },
  China: { id: 'cn', name: 'China' },
  Pakistan: { id: 'pk', name: 'Pakistan' },
  Vietnam: { id: 'vn', name: 'Vietnam' },
  Somalia: { id: 'so', name: 'Somalia' },
  Somaliland: { id: 'so', name: 'Somalia' },
  Macao: { id: 'cn', name: 'China' }, // a spot in tiny Macao that Google placed in China
  India: { id: 'in', name: 'India' },
  'Siachen Glacier': { id: 'in', name: 'India' },
  'United States of America': { id: 'us', name: 'United States' },
  'Puerto Rico': { id: 'pr', name: 'Puerto Rico' },
}

describe("Google's country IDs to grey", () => {
  test('follow the region and mode, with Google’s name for each', () => {
    const grey = greyPlaceIds(TABLE, 'world', 'move')
    expect(grey.get('cn')).toBe('China')
    expect(grey.has('fr')).toBe(false)
    expect(grey.has('vn')).toBe(false)
    expect(greyPlaceIds(TABLE, 'world', 'none').has('cn')).toBe(false)
  })
  test('a Google country stays clear if any of its parts is in play', () => {
    const grey = greyPlaceIds(TABLE, 'world', 'move')
    expect(grey.has('in')).toBe(false) // India is in play, so Siachen, which Google counts in it, stays clear too
    expect(grey.get('so')).toBe('Somalia') // neither part is
  })
  test('a place Google matched to another country we have by name is left out, so Macao never clears China', () => {
    expect(greyPlaceIds(TABLE, 'asia', 'move').get('cn')).toBe('China')
  })
  test('the USA region greys everything but the USA', () => {
    const grey = greyPlaceIds(TABLE, 'usa', 'move')
    expect(grey.has('us')).toBe(false)
    expect(grey.get('pr')).toBe('Puerto Rico')
    expect(grey.get('fr')).toBe('France')
  })
})

describe("shading with Google's borders", () => {
  const fakeMap = (available) => {
    const layer = { isAvailable: available, style: undefined }
    return { layer, getFeatureLayer: vi.fn(() => layer), data: { addGeoJson: vi.fn(), setStyle: vi.fn() } }
  }
  test("when the map has Google's country layer, greys countries by their Google ID", async () => {
    const map = fakeMap(true)
    await shadeUnplayableCountries(map, { region: 'world', movement: 'move', placeIds: TABLE })
    expect(map.getFeatureLayer).toHaveBeenCalledWith('COUNTRY')
    expect(map.data.addGeoJson).not.toHaveBeenCalled()
    expect(map.layer.style({ feature: { placeId: 'cn' } })).toMatchObject({ fillOpacity: 0.45 })
    // In-play countries get a fill too faint to see, so their clicks reach the layer as well.
    expect(map.layer.style({ feature: { placeId: 'vn' } })).toMatchObject({ fillOpacity: 0.01, strokeOpacity: 0 })
  })
  test('leaves a grey country clear, clicks included, in a game that already has a place there', async () => {
    const map = fakeMap(true)
    const spots = [{ lat: 35, lng: 105 }]
    const shading = await shadeUnplayableCountries(map, { region: 'world', movement: 'move', placeIds: TABLE, spots })
    expect(map.layer.style({ feature: { placeId: 'cn' } })).toMatchObject({ fillOpacity: 0.01 })
    expect(map.layer.style({ feature: { placeId: 'pk' } })).toMatchObject({ fillOpacity: 0.45 })
    const latLng = { lat: () => 30, lng: () => 103 }
    expect(await greyAtClick(shading, { features: [{ placeId: 'cn' }], latLng })).toBeNull()
    expect(await greyAtMapClick(shading, { lat: 30, lng: 103 })).toBeNull()
  })
  test('falls back to our own outlines when it does not', async () => {
    serveOutlines()
    const map = fakeMap(false)
    await shadeUnplayableCountries(map, { region: 'world', movement: 'move', placeIds: TABLE })
    expect(map.data.addGeoJson).toHaveBeenCalled()
    expect(map.layer.style).toBeUndefined()
  })
})

describe('flashing a grey country', () => {
  test("on Google's borders, by its Google ID, then back to plain grey", async () => {
    vi.useFakeTimers()
    const layer = { isAvailable: true }
    const map = { getFeatureLayer: () => layer, data: { addGeoJson: () => [], setStyle: () => {} } }
    const shading = await shadeUnplayableCountries(map, { region: 'world', placeIds: TABLE })
    flashCountry(map, shading, 'China')
    expect(layer.style({ feature: { placeId: 'cn' } })).toMatchObject({ fillOpacity: 0.8 })
    vi.advanceTimersByTime(1000)
    expect(layer.style({ feature: { placeId: 'cn' } })).toMatchObject({ fillOpacity: 0.45 })
    shading.setMap(null)
    expect(layer.style).toBeNull()
    vi.useRealTimers()
  })
})

describe("a click on Google's grey", () => {
  const click = (placeId, lat, lng) => ({ features: [{ placeId }], latLng: { lat: () => lat, lng: () => lng } })
  const shade = async (region = 'world') => {
    serveOutlines()
    const layer = { isAvailable: true }
    return shadeUnplayableCountries({ getFeatureLayer: () => layer, data: { addGeoJson: () => [], setStyle: () => {} } }, { region, movement: 'move', placeIds: TABLE })
  }
  test("names the country, by Google's name", async () => {
    expect(await greyAtClick(await shade(), click('cn', 35, 105))).toBe('China')
  })
  test('is allowed within a few km of an in-play country, as the answer may be just there', async () => {
    expect(await greyAtClick(await shade(), click('cn', 22.6, 103.9))).toBeNull() // by the Vietnam border
  })
  test('is allowed on a country Google shows but we never grey', async () => {
    expect(await greyAtClick(await shade(), click('vn', 21, 105.8))).toBeNull()
  })
})

describe("grey countries Google has no ID for", () => {
  // A Data layer, even one that ignores clicks, would swallow clicks meant
  // for Google's country layer; plain polygons don't.
  test('are drawn from our outlines as polygons, only those, and taken off with the shading', async () => {
    const drawn = []
    vi.stubGlobal('google', {
      maps: {
        Polygon: class {
          constructor(options) { this.options = options; drawn.push(this) }
          setMap(map) { this.map = map }
        },
      },
    })
    const layer = { isAvailable: true }
    const map = { getFeatureLayer: () => layer, data: { addGeoJson: vi.fn(), setStyle: vi.fn() } }
    const shading = await shadeUnplayableCountries(map, { region: 'world', movement: 'move', placeIds: TABLE })
    expect(map.data.addGeoJson).not.toHaveBeenCalled()
    const names = shading.extra.map((place) => place.name)
    expect(names).toContain('W. Sahara')
    // China has a Google ID, so only its part of Kashmir, which Google leaves out, is drawn.
    expect(shading.extra.filter((place) => place.name === 'China').some((place) => contains(place, { lat: 39.9, lng: 116.4 }))).toBe(false)
    expect(drawn.length).toBeGreaterThan(0)
    expect(drawn.every((p) => p.options.map === map && p.options.clickable === false)).toBe(true)
    const lngs = drawn.flatMap((p) => p.options.paths.flat().map(({ lng }) => lng))
    expect(Math.max(...lngs)).toBeLessThanOrEqual(180)
    shading.setMap(null)
    expect(drawn.every((p) => p.map === null)).toBe(true)
  })
})

describe("a click off every Google country (sea, or a disputed area Google leaves out)", () => {
  const shade = async () => {
    const layer = { isAvailable: true }
    return shadeUnplayableCountries({ getFeatureLayer: () => layer, data: {} }, { region: 'world', movement: 'move', placeIds: TABLE })
  }
  test("is checked against our outlines: Western Sahara's coast, which Google leaves out", async () => {
    expect(await greyAtMapClick(await shade(), { lat: 25.198, lng: -14.582 })).toBe('W. Sahara')
    expect(await greyAtMapClick(await shade(), { lat: 23.999, lng: -12.648 })).toBe('W. Sahara')
  })
  test('open sea takes a pin', async () => {
    expect(await greyAtMapClick(await shade(), { lat: 25.198, lng: -18.669 })).toBeNull()
  })
})

describe('places Google draws inside another country', () => {
  test('Siachen Glacier is not drawn grey on its own: Google shows it in India, so it follows India', async () => {
    vi.stubGlobal('google', { maps: { Polygon: class { constructor(o) { this.options = o } setMap() {} } } })
    const layer = { isAvailable: true }
    // As in the real table: the lookup found no country of its own for Siachen.
    const { 'Siachen Glacier': _, ...table } = TABLE
    const shading = await shadeUnplayableCountries({ getFeatureLayer: () => layer, data: {} }, { region: 'world', movement: 'move', placeIds: table })
    expect(shading.extra.map((p) => p.name)).not.toContain('Siachen Glacier')
    expect(shading.extra.map((p) => p.name)).toContain('W. Sahara')
  })
})

test('a click on Siachen Glacier follows India too: in play wherever India is', async () => {
  const layer = { isAvailable: true }
  const { 'Siachen Glacier': _, ...table } = TABLE
  const shading = await shadeUnplayableCountries({ getFeatureLayer: () => layer, data: {} }, { region: 'world', movement: 'move', placeIds: table })
  expect(await greyAtMapClick(shading, { lat: 35.4, lng: 77.0 })).toBeNull()
  const europe = await shadeUnplayableCountries({ getFeatureLayer: () => layer, data: {} }, { region: 'europe', movement: 'move', placeIds: table })
  expect(await greyAtMapClick(europe, { lat: 35.4, lng: 77.0 })).toBe('Siachen Glacier')
})

describe('Kashmir, which Google leaves out of every country and stripes', () => {
  const shade = async (region, movement) => {
    vi.stubGlobal('google', { maps: { Polygon: class { constructor(o) { this.options = o } setMap() {} } } })
    const layer = { isAvailable: true }
    return shadeUnplayableCountries({ getFeatureLayer: () => layer, data: {} }, { region, movement, placeIds: TABLE })
  }
  const GILGIT = { lat: 35.92, lng: 74.31 }
  const AKSAI_CHIN = { lat: 35.0, lng: 79.3 }
  const SRINAGAR = { lat: 34.08, lng: 74.8 }
  const drawnAt = (shading, point) => shading.extra.filter((place) => contains(place, point)).map((place) => place.name)
  test('the parts Pakistan and China hold are drawn grey and named after them', async () => {
    const shading = await shade('world', 'move')
    expect(drawnAt(shading, GILGIT)).toEqual(['Pakistan'])
    expect(drawnAt(shading, AKSAI_CHIN)).toEqual(['China'])
    expect(await greyAtMapClick(shading, GILGIT)).toBe('Pakistan')
    expect(await greyAtMapClick(shading, AKSAI_CHIN)).toBe('China')
  })
  test("India's part stays clear and takes a pin", async () => {
    const shading = await shade('world', 'move')
    expect(drawnAt(shading, SRINAGAR)).toEqual([])
    expect(await greyAtMapClick(shading, SRINAGAR)).toBeNull()
  })
  test("only Pakistan's own part of Kashmir is drawn, not Pakistan itself, which Google greys", async () => {
    const shading = await shade('world', 'move')
    expect(drawnAt(shading, { lat: 33.69, lng: 73.05 })).toEqual([]) // Islamabad
  })
  test('a part is left clear when its country is in play', async () => {
    const shading = await shade('asia', 'none') // No move adds Pakistan and China
    expect(drawnAt(shading, GILGIT)).toEqual([])
    expect(drawnAt(shading, AKSAI_CHIN)).toEqual([])
  })
})
