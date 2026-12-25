import { beforeEach, describe, expect, test, vi } from 'vitest'
import { belongsTo, contains, loadPickArea, makePlace, mostSmall, onLandOf, pickAreaConfig, pickPlace, prepareBorders, randomPointInPlace, searchRadiusM } from '../../src/lib/pickAreas'
import { serveOutlines } from '../support/outlines'
import { encodeCells } from '../../src/lib/coverage'
import { NO_MOVE_EXTRAS } from '../../src/lib/noMoveCountries'
import { STREET_VIEW_COUNTRIES } from '../../src/lib/streetViewCountries'

const box = (s, w, n, e) => [[[w, s], [e, s], [e, n], [w, n]]]
const random = (...values) => values.forEach((v) => vi.spyOn(Math, 'random').mockReturnValueOnce(v))

beforeEach(serveOutlines)

describe('a place', () => {
  test("weighs the square root of its size, so bigger places don't take over", () => {
    const small = makePlace('small', [box(0, 0, 1, 1)])
    const big = makePlace('big', [box(0, 0, 1, 4)])
    expect(small.area).toBeCloseTo(12363, -2)
    expect(big.area / small.area).toBeCloseTo(4, 5)
    expect(big.weight / small.weight).toBeCloseTo(2, 5)
  })
  test('only counts for the part inside its region', () => {
    const half = makePlace('half', [box(0, 0, 1, 2)], [0, 0, 1, 1])
    expect(half.area).toBeCloseTo(makePlace('all', [box(0, 0, 1, 1)]).area, 5)
    expect(contains(half, { lat: 0.5, lng: 0.5 })).toBe(true)
    expect(contains(half, { lat: 0.5, lng: 1.5 })).toBe(false)
  })
  test('can cross the date line', () => {
    const place = makePlace('islands', [box(0, 179, 1, 182)])
    expect(contains(place, { lat: 0.5, lng: -179 })).toBe(true)
    expect(contains(place, { lat: 0.5, lng: -177 })).toBe(false)
  })
  test('is searched more widely the bigger it is, from 5 to 100 km', () => {
    expect([1, 40_000, 1e8].map((area) => searchRadiusM({ area }))).toEqual([5_000, 50_000, 100_000])
  })
})

test.each([[0, 'a'], [0.24, 'a'], [0.25, 'b'], [0.74, 'b'], [0.75, 'c'], [0.999, 'c']])(
  'picking with weights 1, 2 and 1: %d gives %s', (roll, name) => {
    random(roll)
    expect(pickPlace({ places: [{ name: 'a', weight: 1 }, { name: 'b', weight: 2 }, { name: 'c', weight: 1 }], totalWeight: 4 }).name).toBe(name)
  })

describe('picking around the places already taken', () => {
  const area = { places: [{ name: 'a', weight: 1 }, { name: 'b', weight: 2 }, { name: 'c', weight: 1 }], totalWeight: 4 }
  test.each([[0, 'a'], [0.49, 'a'], [0.5, 'c'], [0.999, 'c']])('the rest keep their own odds: without b, %d gives %s', (roll, name) => {
    random(roll)
    expect(pickPlace(area, { taken: new Set(['b']) }).name).toBe(name)
  })
  test('with every place taken, any will do', () => {
    random(0.3)
    expect(pickPlace(area, { taken: new Set(['a', 'b', 'c']) }).name).toBe('b')
  })
})

describe('variety in a World game', () => {
  const place = (name, area) => ({ name, area, weight: 1 })
  const area = { places: [place('Malta', 300), place('Belgium', 30_000), place('Israel', 22_000), place('Laos', 229_000), place('Peru', 1_280_000)] }
  /** Every place that can come up. */
  const possible = (options) => [...new Set(Array.from({ length: 300 }, () => pickPlace(area, options).name))].sort()

  test('at most 1 small country in 3 rounds, 2 in 5 and 4 in 10', () => expect([3, 5, 10].map(mostSmall)).toEqual([1, 2, 4]))
  test('once a game has its small countries, only larger ones come up', () => {
    expect(possible({ taken: new Set(['Malta']), rounds: 5 })).toEqual(['Belgium', 'Israel', 'Laos', 'Peru'])
    expect(possible({ taken: new Set(['Malta', 'Belgium']), rounds: 5 })).toEqual(['Laos', 'Peru'])
    expect(possible({ taken: new Set(['Malta']), rounds: 3 })).toEqual(['Laos', 'Peru'])
  })
  test('countries of recent rounds sit out, small ones without counting towards the game', () => {
    expect(possible({ recent: ['Malta', 'Belgium', 'Peru'], rounds: 3 })).toEqual(['Israel', 'Laos'])
  })
  test('when the rules leave nothing, a recent country comes back before one of this game', () => {
    expect(possible({ taken: new Set(['Laos', 'Malta']), recent: ['Peru'], rounds: 3 })).toEqual(['Belgium', 'Israel', 'Peru'])
  })
})

test('a random point is inside the place, and skips holes', () => {
  const ring = makePlace('ring', [[...box(0, 0, 10, 10), ...box(4, 4, 6, 6)]])
  random(0, 0.5, 0.5, 0.1, 0.1) // the part, then a point in the hole, then one outside it
  const point = randomPointInPlace(ring)
  expect(point.lng).toBeCloseTo(1, 5)
  expect(contains(ring, point)).toBe(true)
})

describe('with a coverage map', () => {
  const place = makePlace('p', [box(0, 0, 10, 10)])
  test('points come only from squares known to have photos', () => {
    const covered = { ...place, cells: [[2, 3, 3, 4]] }
    for (let i = 0; i < 200; i++) {
      const { lat, lng } = randomPointInPlace(covered)
      expect(lat >= 2 && lat <= 3 && lng >= 3 && lng <= 4).toBe(true)
    }
  })
  test('squares are picked by their size on the ground', () => {
    const wide = makePlace('wide', [box(0, 0, 61, 1)])
    const covered = { ...wide, cells: [[0, 0, 1, 1], [59, 0, 60, 1]] } // the northern one has half the area
    let north = 0
    for (let i = 0; i < 6000; i++) if (randomPointInPlace(covered).lat > 30) north++
    expect(north / 6000).toBeCloseTo(1 / 3, 1)
  })
  test('a square partly outside the country only gives points inside it', () => {
    const covered = { ...place, cells: [[9, 9, 11, 11]] }
    for (let i = 0; i < 200; i++) expect(contains(place, randomPointInPlace(covered))).toBe(true)
  })
  test('a square that keeps missing the country falls back to the whole country', () => {
    const covered = { ...place, cells: [[20, 20, 21, 21]] }
    expect(contains(place, randomPointInPlace(covered))).toBe(true)
  })
})

test('a place too thin to hit falls back to its corner', () => {
  const sliver = makePlace('sliver', [box(0, 10, 10, 11)])
  vi.spyOn(Math, 'random').mockReturnValue(1) // always just outside
  expect(randomPointInPlace(sliver)).toEqual({ lat: 0, lng: 10 })
})

describe('whether a photo belongs to the country picked', () => {
  const [here, neighbour] = [makePlace('here', [box(0, 0, 1, 1)]), makePlace('neighbour', [box(0, 1, 1, 2)])]
  const area = { config: { clip: [-5, -5, 5, 5] }, others: [here, neighbour] }
  const km = (n) => n / 111
  test.each([
    ['inside it', { lat: 0.5, lng: 0.5 }, true, true],
    ['just off its coast', { lat: 0.5, lng: -km(2) }, true, true],
    ['out at sea, which only suits Google\'s own photos', { lat: 0.5, lng: -km(20) }, true, false],
    ['over the border', { lat: 0.5, lng: 1 + km(1) }, false, false],
    ['outside the region', { lat: 6, lng: 0.5 }, false, false],
  ])('%s', (_, point, googles, anyones) => {
    expect(belongsTo(area, here, point)).toBe(googles)
    expect(onLandOf(area, here, point)).toBe(anyones)
  })
})

describe('the real borders', () => {
  // Spots a 2,000-round test found in the wrong country: the outlines picks are drawn from are
  // too rough for small countries and river borders, so near a border the check uses exact ones.
  const world = () => loadPickArea('world', 'move')
  const placeIn = (area, name) => area.places.find((p) => p.name === name)
  const checked = async (check, area, name, point) => {
    await prepareBorders(area, placeIn(area, name), point)
    return check(area, placeIn(area, name), point)
  }
  test.each([
    ['Monaco', 'La Turbie, France', 43.7453, 7.3938],
    ['Monaco', 'Beausoleil, France', 43.7508, 7.4254],
    ['Laos', 'Nakhon Phanom, Thailand', 17.8082, 104.3590],
    ['Laos', 'Bueng Kan, Thailand', 18.4427, 103.4165],
    ['Laos', 'Chiang Rai, Thailand', 20.3953, 100.2936],
    ['Liechtenstein', 'Sevelen, Switzerland', 47.1178, 9.5129],
    ['Liechtenstein', 'Buchs, Switzerland', 47.1658, 9.4888],
    ['Andorra', 'Catalonia, Spain', 42.5058, 1.4430],
  ])('%s does not take a photo in %s', async (name, _, lat, lng) => {
    expect(await checked(belongsTo, await world(), name, { lat, lng })).toBe(false)
  })
  test.each([
    ['Monaco', 'Monte Carlo', 43.7397, 7.4270],
    ['Monaco', 'Fontvieille', 43.7308, 7.4180],
    ['Laos', 'Vientiane', 17.9667, 102.6000],
    ['Thailand', 'Nakhon Phanom', 17.8082, 104.3590],
    ['Liechtenstein', 'Vaduz', 47.1410, 9.5215],
    ['Andorra', 'Andorra la Vella', 42.5063, 1.5218],
    ['Switzerland', 'Sevelen', 47.1178, 9.5129],
    // geoBoundaries puts Hong Kong in China; the game keeps it apart.
    ['Hong Kong', 'Kowloon', 22.3, 114.17],
  ])('%s still takes a photo in %s', async (name, _, lat, lng) => {
    expect(await checked(belongsTo, await world(), name, { lat, lng })).toBe(true)
  })
  // Natural Earth's 1:50m Macao sits mostly over Zhuhai, so every Macao round was the same
  // spot on the China border; its outline now comes from the 1:10m shapes.
  test.each([['Macau peninsula', 22.19, 113.545, true], ['Taipa', 22.157, 113.553, true], ['Coloane', 22.13, 113.56, true], ['Zhuhai', 22.235, 113.53, false]])(
    'Macao: %s', async (_, lat, lng, inMacao) => {
      const area = await world()
      expect(contains(placeIn(area, 'Macao'), { lat, lng })).toBe(inMacao)
      expect(await checked(belongsTo, area, 'Macao', { lat, lng })).toBe(inMacao)
    },
  )
  test('No move rounds use the finer borders too', async () => {
    const area = await loadPickArea('world', 'none')
    expect(await checked(onLandOf, area, 'Monaco', { lat: 43.7453, lng: 7.3938 })).toBe(false)
    expect(await checked(onLandOf, area, 'Monaco', { lat: 43.7397, lng: 7.4270 })).toBe(true)
  })
  test('deep inside a country fetches no borders', async () => {
    const area = await world()
    const russia = placeIn(area, 'Russia')
    const fetched = []
    const real = globalThis.fetch
    vi.stubGlobal('fetch', (url) => (fetched.push(url), real(url)))
    await prepareBorders(area, russia, { lat: 56, lng: 60 })
    expect(fetched).toEqual([])
    expect(belongsTo(area, russia, { lat: 56, lng: 60 })).toBe(true)
  })
})

describe('the real regions', () => {
  test('the United States has 50 states and DC', async () => {
    const { places, totalWeight } = await loadPickArea('usa', 'move')
    expect(places).toHaveLength(51)
    expect(totalWeight).toBeCloseTo(places.reduce((sum, p) => sum + Math.sqrt(p.area), 0), 5)
  })
  test('Europe only counts the western part of Russia', async () => {
    const { places } = await loadPickArea('europe', 'move')
    const russia = places.find((p) => p.name === 'Russia')
    expect(contains(russia, { lat: 55.7, lng: 37.6 })).toBe(true)
    expect(contains(russia, { lat: 56, lng: 93 })).toBe(false)
  })
  test.each(['move', 'none'])("in the World a country's size counts, but levels off (%s)", async (movement) => {
    const { places } = await loadPickArea('world', movement)
    expect(places.length).toBeGreaterThan(50)
    const weight = (name) => places.find((p) => p.name === name).weight
    expect(weight('Germany') / weight('Monaco')).toBeCloseTo(2.45, 1)
    expect(weight('Russia') / weight('Monaco')).toBeCloseTo(2.85, 1)
    expect(weight('Russia') / weight('Germany')).toBeCloseTo(1.16, 1)
  })
  test('World Move around rounds leave out Togo, Mauritania and Mozambique, No move keeps them', async () => {
    const names = (m) => pickAreaConfig('world', m).names
    for (const name of ['Togo', 'Mauritania', 'Mozambique']) {
      expect(names('move').has(name)).toBe(false)
      expect(names('none').has(name)).toBe(true)
    }
  })
  test.each([
    ['world', 'Madagascar'], ['africa', 'Madagascar'], ['world', 'Guernsey'], ['europe', 'Guernsey'],
    ['world', 'Tanzania'], ['africa', 'Tanzania'],
  ])(
    '%s Move around rounds leave out %s (hardly any Google-made Street View), No move keeps it', (region, name) => {
      expect(pickAreaConfig(region, 'move').names.has(name)).toBe(false)
      expect(pickAreaConfig(region, 'none').names.has(name)).toBe(true)
    },
  )
  test.each([['world', 'Macao'], ['asia', 'Macao'], ['world', 'Laos'], ['asia', 'Laos']])(
    '%s Move around rounds keep %s', (region, name) => expect(pickAreaConfig(region, 'move').names.has(name)).toBe(true),
  )
  test.each(['europe', 'asia', 'africa'])('every country %s picks from is in the World too', (region) => {
    const world = pickAreaConfig('world', 'move').names
    expect([...pickAreaConfig(region, 'move').names].filter((n) => !world.has(n) && n !== 'France')).toEqual([])
  })
  test.each(['europe', 'asia', 'africa', 'usa'])('%s still weighs places by the square root of their size', async (region) => {
    const { places } = await loadPickArea(region, 'move')
    for (const p of places) expect(p.weight).toBeCloseTo(Math.sqrt(p.area), 5)
  })
  test('No move opens up more countries, except in the United States', () => {
    expect(pickAreaConfig('world', 'none').names.size).toBeGreaterThan(pickAreaConfig('world', 'move').names.size)
    expect(pickAreaConfig('usa', 'none')).toBe(pickAreaConfig('usa', 'move'))
  })
})

describe('the coverage map in a real region', () => {
  const coverage = { countries: { France: { s: 42, w: -5, dLat: 1, dLng: 1, rows: 10, cols: 14, bits: '' } } }
  async function fresh(file) {
    vi.resetModules()
    vi.stubGlobal('fetch', async (url) => {
      if (url === '/geo/coverage.json') return file ? { ok: true, json: async () => file } : { ok: false }
      const text = await (await import('node:fs/promises')).readFile(new URL(`../../public${url}`, import.meta.url), 'utf8')
      return { ok: true, json: async () => JSON.parse(text) }
    })
    return import('../../src/lib/pickAreas')
  }
  coverage.countries.France = encodeCells(coverage.countries.France, [6 * 14 + 7]) // around 48°N 2°E, Paris

  test('Move around rounds draw points from the squares with photos', async () => {
    const { loadPickArea, randomPointInPlace } = await fresh(coverage)
    const { places } = await loadPickArea('europe', 'move')
    const france = places.find((p) => p.name === 'France')
    expect(france.cells).toEqual([[48, 2, 49, 3]])
    const { lat, lng } = randomPointInPlace(france)
    expect(lat >= 48 && lat <= 49 && lng >= 2 && lng <= 3).toBe(true)
    expect(places.find((p) => p.name === 'Spain').cells).toBeUndefined()
  })
  test("No move rounds don't, since people's own photos reach further", async () => {
    const { loadPickArea } = await fresh(coverage)
    const { places } = await loadPickArea('europe', 'none')
    expect(places.find((p) => p.name === 'France').cells).toBeUndefined()
  })
  test('without a coverage file, every country is used as before', async () => {
    const { loadPickArea } = await fresh(null)
    const { places } = await loadPickArea('world', 'move')
    expect(places.length).toBeGreaterThan(50)
    expect(places.every((p) => !p.cells)).toBe(true)
  })

  test("the outlines' version is in their address, so a kept copy is never an old one", async () => {
    const { loadPickArea } = await fresh(coverage)
    vi.stubEnv('VITE_GEO_VERSION', 'abc123')
    const asked = []
    const answer = globalThis.fetch
    vi.stubGlobal('fetch', (url) => asked.push(url) && answer(url.replace('?v=abc123', '')))
    await loadPickArea('europe', 'move')
    expect(asked.sort()).toEqual(['/geo/countries.json?v=abc123', '/geo/coverage.json?v=abc123'])
  })
  test('regions share the outlines of the whole world, worked out once', async () => {
    const { loadPickArea } = await fresh(coverage)
    const [europe, asia] = await Promise.all([loadPickArea('europe', 'move'), loadPickArea('asia', 'none')])
    expect(europe.others.length).toBeGreaterThan(200)
    expect(europe.others.every((place, i) => place === asia.others[i])).toBe(true)
  })

  describe('after a download that failed', () => {
    /** Like fresh(), but the first request for each file in `failing` fails, as on a bad connection. */
    async function flaky(failing) {
      const pickAreas = await fresh(coverage)
      const real = globalThis.fetch
      const failed = new Set()
      vi.stubGlobal('fetch', async (url) => {
        if (failing.includes(url) && !failed.has(url)) {
          failed.add(url)
          throw new TypeError('Failed to fetch')
        }
        return real(url)
      })
      return pickAreas
    }
    test('the outlines are fetched again the next time, instead of staying lost for the whole visit', async () => {
      const { loadPickArea } = await flaky(['/geo/countries.json'])
      await expect(loadPickArea('world', 'move')).rejects.toThrow()
      const { places } = await loadPickArea('world', 'move')
      expect(places.length).toBeGreaterThan(50)
    })
    test('the coverage map is fetched again the next time too', async () => {
      const { loadPickArea } = await flaky(['/geo/coverage.json'])
      const first = await loadPickArea('europe', 'move') // this round makes do without it
      expect(first.places.find((p) => p.name === 'France').cells).toBeUndefined()
      const second = await loadPickArea('europe', 'move')
      expect(second.places.find((p) => p.name === 'France').cells).toEqual([[48, 2, 49, 3]])
      expect(await loadPickArea('europe', 'move')).toBe(second) // and then kept
    })
  })
})

describe('the countries of Move around and No move', () => {
  test('are listed once: No move adds only ones Move around leaves out', () => {
    for (const [region, extras] of Object.entries(NO_MOVE_EXTRAS)) {
      const move = pickAreaConfig(region === 'elsewhere' ? 'world' : region, 'move').names
      expect(extras.filter((name) => move.has(name) || STREET_VIEW_COUNTRIES.has(name))).toEqual([])
    }
  })
  test("Move around's all have squares with photos to pick from, but for Macao, where any point will do", async () => {
    for (const region of ['world', 'europe', 'asia', 'africa']) {
      const { places } = await loadPickArea(region, 'move')
      expect(places.length).toBe(pickAreaConfig(region, 'move').names.size)
      expect(places.filter((p) => !p.cells?.length && p.name !== 'Macao').map((p) => p.name)).toEqual([])
    }
  })
})
