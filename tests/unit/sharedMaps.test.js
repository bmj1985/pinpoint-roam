// @vitest-environment happy-dom
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'

vi.mock('../../src/lib/googleMaps', () => import('../support/googleMaps.js'))

const box = () => document.body.appendChild(document.createElement('div'))
beforeEach(() => {
  document.body.innerHTML = ''
  vi.resetModules()
})

describe('one Google map for the whole visit', () => {
  let shared
  beforeEach(async () => (shared = await import('../../src/lib/sharedMap')))

  test('moves from screen to screen, clearing what the last one drew', async () => {
    const [first, second] = [box(), box()]
    const one = await shared.takeMap(first)
    const [marker, line] = [{ map: one.map }, { setMap: vi.fn() }]
    one.keep(marker)
    one.keep(line)
    const clicked = vi.fn()
    one.listen('click', clicked)
    const two = await shared.takeMap(second)
    expect(two.map).toBe(one.map)
    expect(shared.mapLoads.count).toBe(1)
    expect(first.children).toHaveLength(0)
    expect(second.children).toHaveLength(1)
    expect(marker.map).toBeNull()
    expect(line.setMap).toHaveBeenCalledWith(null)
    two.map.fire('click')
    expect(clicked).not.toHaveBeenCalled()
  })
  test("a slow screen can't draw on the next one", async () => {
    const one = await shared.takeMap(box())
    await shared.takeMap(box())
    const late = { map: one.map }
    one.keep(late)
    one.listen('click', () => {})
    expect(late.map).toBeNull()
  })
  test('is parked, hidden, between screens', async () => {
    const screen = box()
    const session = await shared.takeMap(screen)
    session.release()
    session.release()
    expect(screen.children).toHaveLength(0)
    expect(document.querySelector('[aria-hidden=true] [data-testid=map]')).not.toBeNull()
  })
})

describe('one Street View viewer for the whole visit', () => {
  const start = { panoId: '40,-83', lat: 40, lng: -83 }
  const next = { panoId: '10,10', lat: 10, lng: 10 }
  let shared
  beforeEach(async () => (shared = await import('../../src/lib/sharedPanorama')))
  const press = (key) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    document.querySelector('[data-testid=street-view]').dispatchEvent(event)
    return event.defaultPrevented
  }

  test('moves to each round', async () => {
    const one = await shared.takePanorama(box(), { start })
    one.release()
    const second = box()
    const two = await shared.takePanorama(second, { start: next })
    expect(two.panorama).toBe(one.panorama)
    expect(shared.panoramaLoads.count).toBe(1)
    expect(two.panorama.getPano()).toBe('10,10')
    expect(second.children).toHaveLength(1)
  })
  test('No move rounds stay on the spot', async () => {
    const { panorama } = await shared.takePanorama(box(), { start, locked: true })
    panorama.setPano('41,-83')
    expect(panorama.getPano()).toBe('40,-83')
    expect([press('ArrowUp'), press('w'), press('ArrowLeft')]).toEqual([true, true, false])
  })
  test('Move around rounds can wander off', async () => {
    const { panorama } = await shared.takePanorama(box(), { start })
    panorama.setPano('41,-83')
    expect(panorama.getPano()).toBe('41,-83')
    expect(press('ArrowUp')).toBe(false)
  })
  test('a round that ends while it loads is not shown', async () => {
    const taking = shared.takePanorama(box(), { start })
    const second = shared.takePanorama(box(), { start: next })
    expect((await taking).panorama).toBeNull()
    expect((await second).panorama.getPano()).toBe('10,10')
  })
})

describe('drawing on the map', () => {
  const map = () => ({ setCenter: vi.fn(), setZoom: vi.fn(), panBy: vi.fn(), fitBounds: vi.fn() })
  let helpers
  beforeEach(async () => (helpers = await import('../../src/lib/mapHelpers')))
  test('markers and lines go on the map', async () => {
    const m = map()
    expect(await helpers.addMarker(m, { lat: 1, lng: 2 }, { color: 'red', title: 'Here' })).toMatchObject({ map: m, position: { lat: 1, lng: 2 }, title: 'Here' })
    expect(await helpers.addGuessLine(m, 'a', 'b')).toMatchObject({ map: m, path: ['a', 'b'] })
  })
  test('one point is centred above the card, more are all fitted in', async () => {
    const m = map()
    await helpers.fitTo(m, ['a'], { bottom: 260 })
    expect(m.setCenter).toHaveBeenCalledWith('a')
    expect(m.panBy).toHaveBeenCalledWith(0, 100)
    await helpers.fitTo(m, ['a', 'b'])
    expect(m.fitBounds.mock.calls[0][1]).toEqual({ top: 60, left: 40, right: 40, bottom: 60 })
  })
  test('with a card down the left side, one point sits in the middle of the space to its right', async () => {
    const m = map()
    await helpers.fitTo(m, ['a'], { padding: { top: 60, left: 540, right: 40, bottom: 60 } })
    expect(m.panBy).toHaveBeenCalledWith(-250, 0)
    await helpers.fitTo(m, ['a', 'b'], { padding: { top: 60, left: 540, right: 40, bottom: 60 } })
    expect(m.fitBounds.mock.calls[0][1]).toEqual({ top: 60, left: 540, right: 40, bottom: 60 })
  })
  test('room is left for the card, up to 60% of the map', () => {
    const el = (top, bottom) => ({ getBoundingClientRect: () => ({ top, bottom, height: bottom - top }) })
    expect(helpers.cardClearance(el(700, 900), el(0, 1000))).toBe(340)
    expect(helpers.cardClearance(el(100, 900), el(0, 1000))).toBe(600)
    expect(helpers.cardClearance(null, el(0, 1000))).toBe(60)
  })
})

describe('phones', () => {
  test('the layout follows the screen as it turns', async () => {
    let turned
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: (_, fn) => (turned = fn) }))
    const { compact } = await import('../../src/lib/compact')
    expect(compact.value).toBe(false)
    turned({ matches: true })
    await nextTick()
    expect(compact.value).toBe(true)
  })
})
