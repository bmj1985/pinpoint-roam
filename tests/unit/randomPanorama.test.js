import { beforeEach, describe, expect, test, vi } from 'vitest'
import { haversineKm } from '../../src/lib/geo'
import { createSearch, findRandomPanorama } from '../../src/lib/randomPanorama'
import { serveOutlines } from '../support/outlines'

const google = vi.hoisted(() => ({ getPanorama: null }))
vi.mock('../../src/lib/googleMaps', () => ({
  loadGoogleMaps: async () => ({
    importLibrary: async () => ({
      StreetViewService: class { getPanorama = (request) => google.getPanorama(request) },
      StreetViewSource: { DEFAULT: 'any', GOOGLE: 'google' },
      StreetViewPreference: {},
      spherical: { computeDistanceBetween: (a, b) => haversineKm(a, { lat: b.lat(), lng: b.lng() }) * 1000 },
    }),
  }),
}))

const photo = ({ lat, lng }, extra = {}) => ({
  data: {
    location: { pano: 'PANO', latLng: { lat: () => lat, lng: () => lng }, description: 'Main Street' },
    links: [{}], copyright: '© Google', tiles: { worldSize: { width: 8192, height: 4096 } }, ...extra,
  },
})
/** Looks for a photo in France, where Google answers with `photo(...)`. */
async function search(extra, movement = 'move', place = 'France') {
  const { area, tryIn } = await createSearch('europe', movement)
  google.getPanorama = vi.fn(async ({ location }) => photo(location, extra))
  return tryIn(area.places.find((p) => p.name === place))
}
const named = (description) => ({ location: { pano: 'P', latLng: { lat: () => 46, lng: () => 2 }, description } })
const theirs = { copyright: '© Ana', links: [] }

beforeEach(serveOutlines)

describe('Move around uses only Google\'s own outdoor photos', () => {
  test('a good one is used', async () => {
    const found = await search()
    expect(found).toMatchObject({ panoId: 'PANO', description: 'Main Street' })
    expect(google.getPanorama.mock.calls[0][0]).toMatchObject({ sources: ['google'], radius: 100_000 })
  })
  test.each([
    ["someone's own photo", { copyright: '© Ana' }],
    ['a photo with no way to move on', { links: [] }],
    ['a photo without a place', { location: undefined }],
  ])('not %s', async (_, extra) => expect(await search(extra)).toBeNull())
})

describe('No move also takes people\'s own full 360° photos', () => {
  test('a good one is used', async () => {
    expect(await search(theirs, 'none')).toMatchObject({ panoId: 'PANO' })
    expect(google.getPanorama.mock.calls[0][0].sources).toEqual(['any'])
  })
  test.each([
    ['a strip with blank bands', { ...theirs, tiles: { worldSize: { width: 8192, height: 2000 } } }],
    ['a small one', { ...theirs, tiles: { worldSize: { width: 2000, height: 1000 } } }],
    ['one of unknown size', { ...theirs, tiles: undefined }],
    ["Google's own, standing alone", { links: [] }],
    ['a hotel lobby', { ...theirs, ...named('Hotel Splendid lobby') }],
    ['a reef', { ...theirs, ...named('Coral reef') }],
  ])('not %s', async (_, extra) => expect(await search(extra, 'none')).toBeNull())
})

test('a photo in another country, or far from the point asked for, is skipped', async () => {
  const { area, tryIn } = await createSearch('europe', 'move')
  const [monaco, france] = ['Monaco', 'France'].map((n) => area.places.find((p) => p.name === n))
  google.getPanorama = async () => photo({ lat: 43.78, lng: 7.35 }) // France, a few km from Monaco
  expect(await tryIn(monaco)).toBeNull()
  // Still in France, but whichever of Brittany and Provence is further from the point asked for.
  google.getPanorama = async ({ location }) =>
    photo([{ lat: 48.2, lng: -3 }, { lat: 43.9, lng: 6 }].sort((a, b) => haversineKm(b, location) - haversineKm(a, location))[0])
  expect(await tryIn(france)).toBeNull()
})

describe('finding a place for a round', () => {
  test('tries another country after 4 misses', async () => {
    let tries = 0
    google.getPanorama = async ({ location }) => {
      if (++tries <= 4) throw new Error('ZERO_RESULTS')
      return photo(location)
    }
    expect(await findRandomPanorama('usa', 'move')).toMatchObject({ panoId: 'PANO' })
    expect(tries).toBe(5)
  })
  test('gives up after 40 tries', async () => {
    google.getPanorama = vi.fn(async () => { throw new Error('ZERO_RESULTS') })
    await expect(findRandomPanorama('usa', 'move')).rejects.toThrow('Could not find a Street View location.')
    expect(google.getPanorama).toHaveBeenCalledTimes(40)
  })
  test("still works if the outlines can't be loaded", async () => {
    vi.resetModules() // forget the outlines already loaded
    vi.stubGlobal('fetch', async () => ({ ok: false }))
    const fresh = await import('../../src/lib/randomPanorama')
    google.getPanorama = vi.fn(async ({ location }) => photo(location))
    expect(await fresh.findRandomPanorama('usa', 'move')).toMatchObject({ panoId: 'PANO' })
    expect(google.getPanorama.mock.calls[0][0].radius).toBe(50_000)
  })
})
