import { beforeEach, describe, expect, test, vi } from 'vitest'
import { haversineKm } from '../../src/lib/geo'
import { createSearch, findRandomPanorama } from '../../src/lib/randomPanorama'
import { serveOutlines } from '../support/outlines'
import { contains, loadPickArea } from '../../src/lib/pickAreas'
import { FAMOUS_PLACES } from '../../src/lib/famousPlaces'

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

const photo = ({ lat, lng }, extra = {}) => ((roadStart = { lat, lng }), {
  data: {
    location: { pano: 'PANO', latLng: { lat: () => lat, lng: () => lng }, description: 'Main Street' },
    links: [{ pano: 'R1' }], copyright: '© Google', tiles: { worldSize: { width: 8192, height: 4096 } }, ...extra,
  },
})
/**
 * Google's answer when asked for one pano by its id: R1, R2... run north from
 * the last photo, about 11 m apart, `roadLength` of them, each linked to the next.
 */
let roadLength = 100
let roadStart
const roadPano = (id) => {
  const i = Number(id.slice(1))
  if (!(i >= 1 && i <= roadLength)) throw new Error('ZERO_RESULTS')
  const links = [{ pano: i === 1 ? 'PANO' : `R${i - 1}` }, ...(i < roadLength ? [{ pano: `R${i + 1}` }] : [])]
  return { data: { location: { pano: id, latLng: { lat: () => roadStart.lat + i * 0.0001, lng: () => roadStart.lng } }, links } }
}
/** Answers lookups by id from the road, and searches near a point with `answer`. */
const answering = (answer) => vi.fn(async (request) => (request.pano ? roadPano(request.pano) : answer(request)))
/** Looks for a photo in France, where Google answers with `photo(...)`. */
async function search(extra, movement = 'move', place = 'France') {
  const { area, tryIn } = await createSearch('europe', movement)
  google.getPanorama = answering(({ location }) => photo(location, extra))
  return tryIn(area.places.find((p) => p.name === place))
}
const named = (description) => ({ location: { pano: 'P', latLng: { lat: () => 46, lng: () => 2 }, description } })
const theirs = { copyright: '© Ana', links: [] }

beforeEach(() => {
  serveOutlines()
  roadLength = 100
})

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

describe('Move around skips short sections', () => {
  test('a pano on a stretch of only a few photos is not used', async () => {
    roadLength = 5
    expect(await search()).toBeNull()
  })
  test('a longer section just across a gap is used instead', async () => {
    roadLength = 5
    const { area, tryIn } = await createSearch('europe', 'move')
    const france = area.places.find((p) => p.name === 'France')
    google.getPanorama = answering(({ location, radius }) => {
      if (radius !== 40) return photo(location)
      // Looking on from the dead end at R5, past a gap with no link: the road picks up again at R30.
      roadLength = 100
      return { data: { location: { pano: 'R30', latLng: { lat: () => location.lat, lng: () => location.lng }, description: 'Far Road' },
        links: [{ pano: 'R31' }], copyright: '© Google' } }
    })
    const found = await tryIn(france)
    expect(found).toMatchObject({ panoId: 'R30', description: 'Far Road' })
    const lookingOn = google.getPanorama.mock.calls.map(([r]) => r).find((r) => r.radius === 40)
    expect(lookingOn).toMatchObject({ sources: ['google'] })
  })
  test('one on a long stretch is', async () => {
    roadLength = 40
    expect(await search()).toMatchObject({ panoId: 'PANO' })
  })
  test('No move rounds do not walk the links at all', async () => {
    roadLength = 0
    expect(await search(theirs, 'none')).toMatchObject({ panoId: 'PANO' })
    expect(google.getPanorama).toHaveBeenCalledTimes(1)
  })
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
  google.getPanorama = answering(() => photo({ lat: 43.78, lng: 7.35 })) // France, a few km from Monaco
  expect(await tryIn(monaco)).toBeNull()
  // Still in France, but whichever of Brittany and Provence is further from the point asked for.
  google.getPanorama = answering(({ location }) =>
    photo([{ lat: 48.2, lng: -3 }, { lat: 43.9, lng: 6 }].sort((a, b) => haversineKm(b, location) - haversineKm(a, location))[0]))
  expect(await tryIn(france)).toBeNull()
})

describe('finding a place for a round', () => {
  test('stays with the country picked for 64 misses, so sparse countries come up as often as the rest', async () => {
    let tries = 0
    const asked = []
    google.getPanorama = answering(({ location }) => {
      asked.push(location)
      if (++tries <= 64) throw new Error('ZERO_RESULTS')
      return photo(location)
    })
    expect(await findRandomPanorama('usa', 'move')).toMatchObject({ panoId: 'PANO' })
    expect(tries).toBe(65)
    const { places } = await loadPickArea('usa', 'move')
    // States overlap a little along their borders, so a point can be in two: one of them has all of these.
    expect(places.some((p) => asked.slice(0, 64).every((point) => contains(p, point)))).toBe(true)
  })
  test('gives up after 128 tries, two countries', async () => {
    google.getPanorama = vi.fn(async () => { throw new Error('ZERO_RESULTS') })
    await expect(findRandomPanorama('usa', 'move')).rejects.toThrow('Could not find a Street View location.')
    expect(google.getPanorama).toHaveBeenCalledTimes(128)
  })
  test("still works if the outlines can't be loaded", async () => {
    vi.resetModules() // forget the outlines already loaded
    vi.stubGlobal('fetch', async () => ({ ok: false }))
    const fresh = await import('../../src/lib/randomPanorama')
    google.getPanorama = answering(({ location }) => photo(location))
    expect(await fresh.findRandomPanorama('usa', 'move')).toMatchObject({ panoId: 'PANO' })
    expect(google.getPanorama.mock.calls[0][0].radius).toBe(50_000)
  })
})

describe('the random point', () => {
  // Natural Earth draws Monaco about four times too big, mostly over France: a 5,000-round
  // test found only 12 of 60 Monaco picks, the rest landing in France. Points are drawn
  // inside the exact borders, so Google is asked about Monaco itself.
  test('is drawn inside a small country\'s exact borders', async () => {
    const { area, tryIn } = await createSearch('europe', 'move')
    const monaco = area.places.find((p) => p.name === 'Monaco')
    const asked = []
    google.getPanorama = answering((request) => (asked.push(request.location), photo(request.location)))
    for (let i = 0; i < 20; i++) await tryIn(monaco)
    expect(asked.length).toBeGreaterThan(10)
    expect(asked.filter(({ lat, lng }) => !(lat > 43.724 && lat < 43.752 && lng > 7.408 && lng < 7.44))).toEqual([])
  })
})

describe('a spot in the water by a border, in no outline', () => {
  // By the Szczecin Lagoon: a 115-round game went there for Germany, but it counted as a second round in Poland.
  const spot = { lat: 53.7256, lng: 14.2788 }
  test.each([['Germany', false], ['Poland', true]])('searched for in %s', async (name, used) => {
    const { area, tryIn } = await createSearch('world', 'move')
    let offered = 0
    google.getPanorama = answering(({ location }) => {
      if (haversineKm(location, spot) > 100) throw new Error('ZERO_RESULTS')
      offered++
      return photo(spot)
    })
    const found = []
    for (let i = 0; i < 2000 && offered < 3; i++) found.push(await tryIn(area.places.find((p) => p.name === name)))
    expect(offered).toBe(3)
    expect(found.some(Boolean)).toBe(used)
  })
})

describe('an island of a country that has land borders elsewhere', () => {
  // There are no exact borders to fetch there, which once ruled out all of Réunion, so Africa never went to France.
  test('can be picked, its coast too', async () => {
    const { area, tryIn } = await createSearch('africa', 'move')
    google.getPanorama = answering(({ location }) => photo(location))
    const found = []
    for (let i = 0; i < 30; i++) found.push(await tryIn(area.places.find((p) => p.name === 'France')))
    expect(found.filter(Boolean).length).toBeGreaterThan(20)
  })
})

describe('famous places', () => {
  test('a landmark from the list, facing it, without asking Google', async () => {
    google.getPanorama = vi.fn()
    const avoid = FAMOUS_PLACES.slice(1).map((p) => p.id)
    const [only] = FAMOUS_PLACES
    expect(await findRandomPanorama('famous', 'none', { avoid })).toEqual({
      panoId: only.panoId, lat: only.lat, lng: only.lng, heading: only.heading, pitch: only.pitch, place: only.id,
    })
    expect(google.getPanorama).not.toHaveBeenCalled()
  })
})

describe('no country twice in one game', () => {
  const places = async (region) => (await loadPickArea(region, 'move')).places.map((p) => p.name)
  beforeEach(() => {
    google.getPanorama = answering(({ location }) => photo(location))
  })

  test('searches at the same time that share a list of countries all get different ones', async () => {
    const all = await places('world')
    const taken = new Set(all.slice(10)) // only ten countries left, for ten rounds
    const found = await Promise.all(Array.from({ length: 10 }, () => findRandomPanorama('world', 'move', { taken })))
    expect(found.map((f) => f.country).sort()).toEqual(all.slice(0, 10).sort())
    expect(taken.size).toBe(all.length)
  })
  test('games keep to their share of small countries, even with every search at once, and leave out recent ones', async () => {
    const { places: all } = await loadPickArea('world', 'move')
    const recent = ['Russia', 'Canada', 'Malta']
    for (let game = 0; game < 40; game++) {
      const taken = new Set()
      const found = await Promise.all(Array.from({ length: 5 }, () => findRandomPanorama('world', 'move', { taken, recent, rounds: 5 })))
      const names = found.map((f) => f.country)
      expect(new Set(names).size).toBe(5)
      expect(names.filter((name) => recent.includes(name))).toEqual([])
      expect(all.filter((p) => names.includes(p.name) && p.area < 50_000).length).toBeLessThanOrEqual(2)
    }
  })
  test('a country with nothing to show is given back', async () => {
    google.getPanorama = vi.fn(async () => { throw new Error('ZERO_RESULTS') })
    const taken = new Set(['France'])
    await expect(findRandomPanorama('world', 'move', { taken })).rejects.toThrow()
    expect([...taken]).toEqual(['France'])
  })
  test.each([['africa', 14], ['usa', 51]])('a game as long as %s has places goes to each once', async (region, rounds) => {
    const taken = new Set()
    const found = []
    for (let i = 0; i < rounds; i++) found.push((await findRandomPanorama(region, 'move', { taken, rounds })).country)
    expect(found.sort()).toEqual((await places(region)).sort())
  })
  test('the longest World game goes to every country, past its share of small ones and the recent ones', async () => {
    const taken = new Set()
    const all = await places('world')
    const found = []
    for (let i = 0; i < all.length; i++) found.push((await findRandomPanorama('world', 'move', { taken, rounds: all.length, recent: ['Peru', 'Malta'] })).country)
    expect(found.sort()).toEqual(all.sort())
  })
  test('when the last country left has nothing to show, one comes up again rather than none', async () => {
    const { places: all } = await loadPickArea('africa', 'move')
    const rwanda = all.find((p) => p.name === 'Rwanda')
    google.getPanorama = answering(({ location }) => {
      if (contains(rwanda, location)) throw new Error('ZERO_RESULTS')
      return photo(location)
    })
    const taken = new Set(all.map((p) => p.name).filter((name) => name !== 'Rwanda'))
    const { country } = await findRandomPanorama('africa', 'move', { taken, rounds: 14 })
    expect(country).not.toBe('Rwanda')
  })
  test('once every country is taken, one can come up again', async () => {
    const taken = new Set(await places('africa'))
    const before = taken.size
    expect(await findRandomPanorama('africa', 'move', { taken })).toMatchObject({ panoId: 'PANO' })
    expect(taken.size).toBe(before)
  })
})
