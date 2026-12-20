import { describe, expect, test, vi } from 'vitest'
import { haversineKm } from '../../src/lib/geo'
import { MAX_GAP_M, MAX_LOOKUPS, MAX_SEARCH_LOOKUPS, MIN_STRETCH_M, findStretch, stretchesFar } from '../../src/lib/stretch'

// About 11 m of latitude, the usual gap between Google's car photos.
const STEP = 0.0001

/**
 * A made-up network of panos: `roads` maps a name to how many panos run north
 * (positive) or south (negative) from a shared start, A0, at 0,0. Each pano
 * links to the ones next to it.
 */
function network(roads) {
  const panos = { A0: { pano: 'A0', lat: 0, lng: 0, links: [] } }
  for (const [name, length] of Object.entries(roads)) {
    let previous = panos.A0
    for (let i = 1; i <= Math.abs(length); i++) {
      const pano = { pano: `${name}${i}`, lat: Math.sign(length) * i * STEP, lng: name.charCodeAt(0) * 1e-9, links: [previous.pano] }
      previous.links.push(pano.pano)
      panos[pano.pano] = pano
      previous = pano
    }
  }
  const lookup = vi.fn(async (id) => panos[id] ?? null)
  // The pano nearest a point within `radiusM`, linked or not, as a search by location finds it.
  const nearby = vi.fn(async (point, radiusM) =>
    Object.values(panos)
      .map((pano) => [haversineKm(point, pano) * 1000, pano])
      .filter(([metres]) => metres <= radiusM)
      .sort(([a], [b]) => a - b)[0]?.[1] ?? null)
  return { start: panos.A0, panos, lookup, nearby }
}

/** Adds an unlinked road `length` panos long, running north from `fromLat`. */
function addRoad(panos, name, fromLat, length) {
  for (let i = 0; i < length; i++) {
    panos[`${name}${i}`] = {
      pano: `${name}${i}`, lat: fromLat + i * STEP, lng: 0,
      links: [i > 0 && `${name}${i - 1}`, i < length - 1 && `${name}${i + 1}`].filter(Boolean),
    }
  }
}

const panosFor = (metres) => Math.ceil(metres / 11.1)

describe('a Move around round needs room to move', () => {
  test('a long road counts', async () => {
    const { start, lookup } = network({ N: panosFor(MIN_STRETCH_M) + 5 })
    expect(await stretchesFar(start, lookup)).toBe(true)
  })

  test('a short dead-end section does not', async () => {
    const { start, lookup } = network({ N: 6, S: -6 })
    expect(await stretchesFar(start, lookup)).toBe(false)
  })

  test('a pano with no links does not', async () => {
    expect(await stretchesFar({ pano: 'A0', lat: 0, lng: 0, links: [] }, async () => null)).toBe(false)
  })

  test('the far end can be either way from where the round starts', async () => {
    const { start, lookup } = network({ N: 4, S: -(panosFor(MIN_STRETCH_M) + 5) })
    expect(await stretchesFar(start, lookup)).toBe(true)
  })

  test('along one road it looks up each photo once, and stops once far enough', async () => {
    const { start, lookup } = network({ N: 100 })
    await stretchesFar(start, lookup)
    expect(lookup.mock.calls.length).toBeLessThanOrEqual(panosFor(MIN_STRETCH_M))
    expect(new Set(lookup.mock.calls.map(([id]) => id)).size).toBe(lookup.mock.calls.length)
  })

  test(`gives up after ${MAX_LOOKUPS} lookups`, async () => {
    const { start, lookup } = network({ N: 1000 })
    const farEnough = await stretchesFar(start, lookup, 100_000)
    expect(farEnough).toBe(false)
    expect(lookup).toHaveBeenCalledTimes(MAX_LOOKUPS)
  })

  test('a failed lookup is treated as a dead end', async () => {
    const { start, lookup } = network({ N: 40 })
    lookup.mockImplementation(async () => { throw new Error('UNKNOWN_ERROR') })
    expect(await stretchesFar(start, lookup)).toBe(false)
  })
})

describe('a short section moves the round to a longer one just across a gap', () => {
  // Like the India example: a few linked photos, then a longer road after a gap of about 90 m.
  const gapped = (gapM, more = 40) => {
    const road = network({ N: 6, S: -2 })
    addRoad(road.panos, 'B', 6 * STEP + gapM / 111_195, more)
    return road
  }

  test('a road 90 m on is used instead', async () => {
    const { start, lookup, nearby } = gapped(90)
    expect(await findStretch(start, lookup, nearby)).toMatchObject({ pano: 'B0' })
  })

  test('a long section is kept as it is', async () => {
    const { start, lookup, nearby } = network({ N: 100 })
    expect(await findStretch(start, lookup, nearby)).toBe(start)
    expect(nearby).not.toHaveBeenCalled()
  })

  test(`nothing within ${MAX_GAP_M} m: no round here`, async () => {
    const { start, lookup, nearby } = gapped(MAX_GAP_M + 40)
    expect(await findStretch(start, lookup, nearby)).toBeNull()
  })

  test('a road across the gap that is short too: no round here', async () => {
    const { start, lookup, nearby } = gapped(60, 3)
    expect(await findStretch(start, lookup, nearby)).toBeNull()
  })

  test(`never more than ${MAX_SEARCH_LOOKUPS} lookups in all`, async () => {
    const { start, lookup, nearby } = gapped(90, 1000)
    await findStretch(start, lookup, nearby, 100_000)
    expect(lookup.mock.calls.length + nearby.mock.calls.length).toBeLessThanOrEqual(MAX_SEARCH_LOOKUPS)
  })
})
