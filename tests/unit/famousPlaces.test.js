// @vitest-environment happy-dom
import { beforeEach, describe, expect, test } from 'vitest'
import { chooseView, headingTo, toPlace, viewPoints } from '../../src/lib/famousViews'
import {
  FAMOUS, FAMOUS_PLACES, famousPlace, SEEN_LIMIT, pickFamous, pickFamousSet, placeLabel, rememberSeen, seenFamous,
} from '../../src/lib/famousPlaces'
import { mostSmall } from '../../src/lib/pickAreas'
import { recentCountries, rememberCountry } from '../../src/lib/recentCountries'
import LANDMARKS from '../../src/lib/famousLandmarks.json'
import { haversineKm } from '../../src/lib/geo'

const EIFFEL = { id: 'eiffel-tower', name: 'Eiffel Tower', city: 'Paris', country: 'France', lat: 48.8584, lng: 2.2945, min: 150 }
const metres = (a, b) => haversineKm(a, b) * 1000

describe('the landmark list', () => {
  test('every landmark has a unique id, a name and a place', () => {
    const ids = LANDMARKS.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const l of LANDMARKS) {
      expect(l.id).toMatch(/^[a-z0-9-]+$/)
      expect(l.name).toBeTruthy()
      expect(l.city).toBeTruthy()
      expect(Math.abs(l.lat)).toBeLessThanOrEqual(90)
      expect(Math.abs(l.lng)).toBeLessThanOrEqual(180)
    }
  })
  test('lists more than a hundred landmarks on every inhabited continent', () => {
    expect(LANDMARKS.length).toBeGreaterThan(100)
    const has = (s, w, n, e) => LANDMARKS.some((l) => l.lat >= s && l.lat <= n && l.lng >= w && l.lng <= e)
    expect(has(35, -10, 70, 40)).toBe(true) // Europe
    expect(has(-35, -20, 37, 52)).toBe(true) // Africa
    expect(has(-10, 60, 50, 150)).toBe(true) // Asia
    expect(has(15, -130, 60, -60)).toBe(true) // North America
    expect(has(-55, -80, 12, -35)).toBe(true) // South America
    expect(has(-47, 110, -10, 180)).toBe(true) // Oceania
  })
})

describe('finding a view of a landmark', () => {
  test('the heading from one point to another, in degrees clockwise from north', () => {
    const here = { lat: 0, lng: 0 }
    expect(headingTo(here, { lat: 1, lng: 0 })).toBeCloseTo(0)
    expect(headingTo(here, { lat: 0, lng: 1 })).toBeCloseTo(90)
    expect(headingTo(here, { lat: -1, lng: 0 })).toBeCloseTo(180)
    expect(headingTo(here, { lat: 0, lng: -1 })).toBeCloseTo(270)
  })

  test('asks around the landmark, no nearer than it should stand', () => {
    const points = viewPoints(EIFFEL)
    expect(points.length).toBeGreaterThanOrEqual(16)
    for (const p of points) expect(metres(EIFFEL, p)).toBeGreaterThanOrEqual(149)
    // On every side.
    const sides = new Set(points.map((p) => Math.round(headingTo(EIFFEL, p) / 90) % 4))
    expect(sides.size).toBe(4)
  })

  test('asks near the spot to stand on, when a landmark names one', () => {
    const golden = { ...EIFFEL, lat: 37.8199, lng: -122.4783, view: [37.8324, -122.4795] }
    const stand = { lat: 37.8324, lng: -122.4795 }
    const points = viewPoints(golden)
    expect(points[0]).toEqual(stand)
    for (const p of points) expect(metres(stand, p)).toBeLessThan(80)
  })

  const pano = (id, distance, bearing, google = true) => {
    const lat = EIFFEL.lat + (distance / 111_200) * Math.cos((bearing * Math.PI) / 180)
    const lng = EIFFEL.lng + (distance / (111_200 * Math.cos((EIFFEL.lat * Math.PI) / 180))) * Math.sin((bearing * Math.PI) / 180)
    return { pano: id, lat, lng, google }
  }

  test("takes Google's own photo nearest the landmark that isn't too close", () => {
    const view = chooseView(EIFFEL, [
      pano('under', 40, 0), pano('far', 380, 90), pano('theirs', 160, 0, false), pano('good', 200, 180), pano('good', 200, 180),
    ])
    expect(view.pano).toBe('good')
  })

  test('nothing when only people’s own photos or none are near', () => {
    expect(chooseView(EIFFEL, [pano('theirs', 160, 0, false)])).toBeNull()
    expect(chooseView(EIFFEL, [])).toBeNull()
    expect(chooseView(EIFFEL, [pano('too far', 2000, 0)])).toBeNull()
  })

  test('the photo nearest the spot to stand on, when a landmark names one', () => {
    const at = pano('x', 300, 90)
    const withView = { ...EIFFEL, view: [at.lat, at.lng] }
    expect(chooseView(withView, [pano('near landmark', 160, 0), pano('on the spot', 305, 90)]).pano).toBe('on the spot')
  })

  test('a place faces the landmark, or the point a landmark names to face', () => {
    const spot = pano('good', 200, 180)
    expect(toPlace(EIFFEL, spot)).toEqual({
      id: 'eiffel-tower', name: 'Eiffel Tower', city: 'Paris', country: 'France',
      panoId: 'good', lat: spot.lat, lng: spot.lng, heading: 0, pitch: 0,
    })
    const canyon = { ...EIFFEL, pitch: -5, target: [EIFFEL.lat, EIFFEL.lng + 0.01] }
    expect(toPlace(canyon, { ...spot, lat: EIFFEL.lat, lng: EIFFEL.lng })).toMatchObject({ heading: 90, pitch: -5 })
  })
})

describe('playing famous places', () => {
  const places = [1, 2, 3, 4, 5].map((n) => ({ id: `p${n}`, name: `Place ${n}`, city: 'Town', country: 'Land', in: `Land ${n}`, km2: 300_000, panoId: `P${n}`, lat: n, lng: n, heading: 10 * n, pitch: 0 }))

  beforeEach(() => localStorage.clear())

  describe('follows the World rules for countries', () => {
    const at = (id, country, km2) => ({ id, name: id, in: country, km2, panoId: id, lat: 0, lng: 0, heading: 0, pitch: 0 })
    const list = [at('us1', 'USA', 9e6), at('us2', 'USA', 9e6), at('us3', 'USA', 9e6), at('peru', 'Peru', 1.3e6), at('be', 'Belgium', 30_000), at('sg', 'Singapore', 500), at('hk', 'Hong Kong', 1000)]
    /** Every place that can come up. */
    const possible = (options) => [...new Set(Array.from({ length: 300 }, () => pickFamous({ places: list, ...options }).place))].sort()

    test('a country is picked first, by its size, so one with many landmarks comes up no more often', () => {
      const picks = Array.from({ length: 6000 }, () => pickFamous({ places: [list[0], list[1], list[2], list[3]] }).place)
      expect(picks.filter((id) => id === 'peru').length / 6000).toBeCloseTo(0.49, 1)
    })
    test('no country twice in a game, though it has more landmarks', () => {
      expect(possible({ avoid: ['us1'] })).toEqual(['be', 'hk', 'peru', 'sg'])
    })
    test('no more small countries once a game has its share', () => {
      expect(possible({ avoid: ['be'], rounds: 5 })).toEqual(['hk', 'peru', 'sg', 'us1', 'us2', 'us3'])
      expect(possible({ avoid: ['be', 'sg'], rounds: 5 })).toEqual(['peru', 'us1', 'us2', 'us3'])
      expect(possible({ avoid: ['be'], rounds: 3 })).toEqual(['peru', 'us1', 'us2', 'us3'])
    })
    test("the last rounds' countries sit out, World rounds' too", async () => {
      await rememberCountry({ country: 'Peru' }, 'world')
      expect(possible()).not.toContain('peru')
      expect(possible({ recent: ['USA'] })).toEqual(['be', 'hk', 'peru', 'sg'])
    })
    test('a landmark shown lately comes back before a rule is broken', () => {
      rememberSeen(['peru'])
      expect(possible({ avoid: ['us1', 'be'], rounds: 3 })).toEqual(['peru'])
    })
    test('and when the rules leave nothing, no landmark of this game is shown again', () => {
      expect(possible({ avoid: ['us1', 'peru', 'be', 'sg', 'hk'] })).toEqual(['us2', 'us3'])
    })
    test('a challenge keeps to them with the real landmarks', () => {
      for (const rounds of [3, 5, 10]) for (let i = 0; i < 100; i++) {
        const picked = pickFamousSet(rounds, { recent: ['France', 'Japan'] }).map((p) => famousPlace(p.place))
        expect(new Set(picked.map((p) => p.in)).size).toBe(rounds)
        expect(picked.filter((p) => ['France', 'Japan'].includes(p.in))).toEqual([])
        expect(picked.filter((p) => p.km2 < 50_000).length).toBeLessThanOrEqual(mostSmall(rounds))
      }
    })
    test('every landmark knows its country, by its name in the outlines, and its size', () => {
      for (const p of FAMOUS_PLACES) expect([p.id, typeof p.in, p.km2 > 0]).toEqual([p.id, 'string', true])
      expect(famousPlace('eiffel-tower')).toMatchObject({ in: 'France' })
      expect(FAMOUS_PLACES.find((p) => p.country === 'Macao')).toMatchObject({ in: 'Macao' })
    })
    test('a round played there is remembered by that name', async () => {
      await rememberCountry({ place: 'eiffel-tower', lat: 0, lng: 0 }, 'famous')
      expect(recentCountries()).toEqual(['France'])
    })
  })

  test('is a region of its own', () => expect(FAMOUS).toBe('famous'))

  test('a round starts at the place, facing the landmark, and knows which it is', () => {
    expect(pickFamous({ places, random: () => 0 })).toEqual({ panoId: 'P1', lat: 1, lng: 1, heading: 10, pitch: 0, place: 'p1' })
  })

  test('never repeats a place in the same game', () => {
    for (let i = 0; i < 20; i++) {
      const { place } = pickFamous({ places, avoid: ['p1', 'p2', 'p3', 'p4'] })
      expect(place).toBe('p5')
    }
  })

  test('prefers places this browser has not shown lately', () => {
    rememberSeen(['p1', 'p2', 'p3'])
    for (let i = 0; i < 20; i++) expect(['p4', 'p5']).toContain(pickFamous({ places }).place)
  })

  test('shows a recent place again rather than none, once all have been seen', () => {
    rememberSeen(['p1', 'p2', 'p3', 'p4', 'p5'])
    expect(pickFamous({ places, avoid: ['p1', 'p2', 'p3', 'p4'] }).place).toBe('p5')
    expect(pickFamous({ places, avoid: ['p1', 'p2', 'p3', 'p4', 'p5'] }).place).toMatch(/^p[1-5]$/)
  })

  test('remembers recent places, newest kept when the list is full', () => {
    rememberSeen(['a', 'b'])
    rememberSeen(['b', 'c'])
    expect(seenFamous()).toEqual(['a', 'b', 'c'])
    rememberSeen(Array.from({ length: 200 }, (_, i) => `x${i}`))
    expect(seenFamous()).toHaveLength(SEEN_LIMIT)
    expect(seenFamous().at(-1)).toBe('x199')
  })

  test('a challenge gets that many different places', () => {
    for (let i = 0; i < 10; i++) {
      const picked = pickFamousSet(5, { places })
      expect(new Set(picked.map((p) => p.place)).size).toBe(5)
    }
  })

  test('names a place for the result screen', () => {
    expect(placeLabel({ name: 'Eiffel Tower', city: 'Paris', country: 'France' })).toBe('Eiffel Tower, Paris, France')
    expect(placeLabel({ name: 'Merlion', city: 'Singapore', country: 'Singapore' })).toBe('Merlion, Singapore')
    expect(placeLabel({ name: 'Western Wall', city: 'Jerusalem', country: '' })).toBe('Western Wall, Jerusalem')
    expect(famousPlace('nowhere')).toBeUndefined()
  })
})
