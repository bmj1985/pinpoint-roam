import { describe, expect, test } from 'vitest'
import { cameraFor, MAX_FIT_ZOOM, ONE_POINT_ZOOM, zoomStep } from '../../src/lib/camera'

const SIZE = { width: 1000, height: 800 }
const PAD = { top: 60, left: 40, right: 40, bottom: 60 }

/** Where a point lands on a map of `size` showing `camera`, in pixels from its top left: Google's own projection. */
function onScreen({ lat, lng }, { center, zoom }, size = SIZE) {
  const world = 256 * 2 ** zoom
  const y = (deg) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (deg * Math.PI) / 360)) / (2 * Math.PI)
  let dx = (lng - center.lng) / 360
  dx -= Math.round(dx) // the short way round
  return { x: size.width / 2 + dx * world, y: size.height / 2 + (y(lat) - y(center.lat)) * world }
}
const inside = (p, size, pad) => p.x >= pad.left - 0.5 && p.x <= size.width - pad.right + 0.5 && p.y >= pad.top - 0.5 && p.y <= size.height - pad.bottom + 0.5

describe('fitting points on the map', () => {
  test.each([
    ['a guess across an ocean', [{ lat: 40, lng: -83 }, { lat: 48, lng: 2 }], PAD],
    ['a near miss', [{ lat: 40, lng: -83 }, { lat: 40.2, lng: -83.1 }], PAD],
    ['north to south', [{ lat: 64, lng: -21 }, { lat: -34, lng: 18 }], PAD],
    ['a card along the bottom', [{ lat: 40, lng: -83 }, { lat: -33, lng: 151 }], { ...PAD, bottom: 400 }],
    ['a card down the left', [{ lat: 48, lng: 2 }, { lat: 60, lng: 25 }, { lat: -1, lng: 37 }], { ...PAD, left: 540 }],
  ])('%s: every point is inside the clear part, and as large as fits', (_, points, pad) => {
    const camera = cameraFor(points, SIZE, pad)
    for (const p of points) expect(inside(onScreen(p, camera), SIZE, pad)).toBe(true)
    // One zoom level in, something would stick out: it's the closest view that fits.
    const closer = { ...camera, zoom: camera.zoom + 1 }
    expect(camera.zoom === MAX_FIT_ZOOM || points.some((p) => !inside(onScreen(p, closer), SIZE, pad))).toBe(true)
  })
  test('points either side of the date line are fitted the short way round', () => {
    const points = [{ lat: -18, lng: 178 }, { lat: -14, lng: -172 }] // Fiji and Samoa
    const camera = cameraFor(points, SIZE, PAD)
    expect(Math.abs(camera.center.lng)).toBeGreaterThan(170)
    expect(camera.zoom).toBeGreaterThan(5)
    for (const p of points) expect(inside(onScreen(p, camera), SIZE, PAD)).toBe(true)
  })
  test('the same spot twice stops at a sensible zoom, centred', () => {
    const spot = { lat: 40, lng: -83 }
    const camera = cameraFor([spot, spot], SIZE, PAD)
    expect(camera.zoom).toBe(MAX_FIT_ZOOM)
    expect(camera.center.lat).toBeCloseTo(40, 3)
    expect(camera.center.lng).toBeCloseTo(-83, 3)
  })
  test('points too far apart to fit show the whole world', () => {
    const camera = cameraFor([{ lat: 70, lng: -170 }, { lat: -50, lng: 10 }, { lat: 0, lng: 120 }], { width: 300, height: 300 }, PAD)
    expect(camera.zoom).toBe(1)
  })
})

describe('one point', () => {
  const spot = { lat: 48, lng: 2 }
  test('sits in the middle of the map', () => {
    const camera = cameraFor([spot], SIZE, PAD)
    expect(camera.zoom).toBe(ONE_POINT_ZOOM)
    expect(onScreen(spot, camera)).toMatchObject({ x: expect.closeTo(500, 0), y: expect.closeTo(400, 0) })
  })
  test('sits in the middle of the space a card leaves clear: above one along the bottom, right of one down the left', () => {
    expect(onScreen(spot, cameraFor([spot], SIZE, { ...PAD, bottom: 260 })).y).toBeCloseTo(300, 0)
    expect(onScreen(spot, cameraFor([spot], SIZE, { ...PAD, left: 540 })).x).toBeCloseTo(750, 0)
  })
})

describe('filling a tall phone map', () => {
  const TALL = { width: 440, height: 830 }
  const world = [{ lat: 52, lng: 0 }, { lat: -34, lng: 18 }, { lat: 13, lng: 100 }, { lat: 34, lng: -118 }]
  test('points spread round the world still fill the map top to bottom, with no grey above or below', () => {
    const camera = cameraFor(world, TALL, PAD, { fillHeight: true })
    expect(256 * 2 ** camera.zoom).toBeGreaterThanOrEqual(TALL.height)
    // The view stays inside the world: its top and bottom edges are on the map.
    const top = onScreen({ lat: 85.0511, lng: camera.center.lng }, camera, TALL).y
    const bottom = onScreen({ lat: -85.0511, lng: camera.center.lng }, camera, TALL).y
    expect(top).toBeLessThanOrEqual(0.5)
    expect(bottom).toBeGreaterThanOrEqual(TALL.height - 0.5)
  })
  test('without it, the same points zoom out further, as on a wide screen', () => {
    expect(cameraFor(world, TALL, PAD).zoom).toBeLessThan(cameraFor(world, TALL, PAD, { fillHeight: true }).zoom)
  })
  test('points close together are fitted as usual', () => {
    const near = [{ lat: 40, lng: -83 }, { lat: 48, lng: 2 }]
    expect(cameraFor(near, TALL, PAD, { fillHeight: true })).toEqual(cameraFor(near, TALL, PAD))
  })
})

describe('zoomStep: one whole zoom level in or out, in a single jump', () => {
  const size = { width: 800, height: 600 }
  const at = { center: { lat: 40, lng: -100 }, zoom: 4 }
  test('from the buttons, the middle stays put', () => {
    const { center, zoom } = zoomStep(at, 1)
    expect(zoom).toBe(5)
    expect(center.lat).toBeCloseTo(40)
    expect(center.lng).toBeCloseTo(-100)
  })
  test('from the wheel, the spot under the pointer stays put', () => {
    const offset = { x: 200, y: -100 }
    const next = zoomStep(at, 1, { offset })
    const px = (camera, lng) => ((lng - camera.center.lng) / 360) * 256 * 2 ** camera.zoom
    const under = -100 + (200 / (256 * 16)) * 360
    expect(px(next, under)).toBeCloseTo(200)
    expect(next.center.lat).toBeGreaterThan(40)
  })
  test('lands on whole levels and stops at the ends', () => {
    expect(zoomStep({ ...at, zoom: 2.4 }, 1).zoom).toBe(3)
    expect(zoomStep({ ...at, zoom: 2.4 }, -1, { min: 1.7 }).zoom).toBe(1.7)
    expect(zoomStep({ ...at, zoom: 21 }, 1).zoom).toBe(21)
  })
})
