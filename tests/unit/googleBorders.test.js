import { describe, expect, test, vi } from 'vitest'
import { greyPlaceIds } from '../../src/lib/googleBorders'
import { flashCountry, greyAtClick, shadeUnplayableCountries } from '../../src/lib/countryShading'
import { serveOutlines } from '../support/outlines'

const TABLE = {
  France: { id: 'fr', name: 'France' },
  China: { id: 'cn', name: 'China' },
  Vietnam: { id: 'vn', name: 'Vietnam' },
  Somalia: { id: 'so', name: 'Somalia' },
  Somaliland: { id: 'so', name: 'Somalia' },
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
    expect(map.layer.style({ feature: { placeId: 'vn' } })).toBeNull()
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
    const map = { getFeatureLayer: () => layer, data: {} }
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
    return shadeUnplayableCountries({ getFeatureLayer: () => layer, data: {} }, { region, movement: 'move', placeIds: TABLE })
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
