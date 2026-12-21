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
  test('each screen starts on the whole world, jumped to with no animation', async () => {
    const one = await shared.takeMap(box())
    one.map.moveCamera({ zoom: 7, center: { lat: 48, lng: 2 } })
    window.testMaps.animated = []
    const two = await shared.takeMap(box())
    expect(two.map).toMatchObject({ zoom: 1, center: { lat: 20, lng: 0 } })
    expect(window.testMaps.animated).toEqual([])
  })
  test("each screen starts as a map: Street View closed, the next screen's figure and map type", async () => {
    const one = await shared.takeMap(box(), { streetViewControl: true, mapTypeId: 'hybrid' })
    const seen = vi.fn()
    one.watchStreetView(seen)
    one.map.getStreetView().setVisible(true)
    expect(seen).toHaveBeenLastCalledWith(true)
    const two = await shared.takeMap(box())
    expect(two.map.getStreetView().getVisible()).toBe(false)
    expect(two.map).toMatchObject({ streetViewControl: false, mapTypeId: 'roadmap' })
    expect(seen).toHaveBeenCalledTimes(1) // the old screen hears nothing more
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
  describe("Google's links", () => {
    const LOGO = 'https://maps.google.com/maps/@40,-83,0a,112.6y,267.15h,90t/data=!3m4!1e1!3m2!1sABC!2e0?source=apiv3'
    /** Puts one of Google's links in the viewer and uses it. Returns whether the browser would still act on it, and Google hear of it. */
    async function use(href, type = 'click') {
      await shared.takePanorama(box(), { start })
      const viewer = document.querySelector('[data-testid=street-view]')
      viewer.innerHTML = `<div><a target="_blank" href="${href}"><img></a></div>`
      const heard = vi.fn((e) => e.preventDefault()) // the test page has nowhere to go
      const blocked = vi.fn()
      viewer.firstChild.addEventListener(type, heard)
      const event = new MouseEvent(type, { bubbles: true, cancelable: true })
      viewer.querySelector('img').dispatchEvent(event)
      if (event.defaultPrevented && !heard.mock.calls.length) blocked()
      return blocked.mock.calls.length === 0
    }
    test.each(['click', 'auxclick', 'contextmenu', 'dragstart'])('the logo stays but does not open the spot: %s', async (type) => {
      expect(await use(LOGO, type)).toBe(false)
      expect(document.querySelector('[data-testid=street-view] a img')).not.toBeNull()
    })
    test.each([
      'https://www.google.com/maps/@40,-83,13z?hl=en-US',
      'https://www.google.com/local/imagery/report/?cb_client=apiv3&image_key=!1e2!2sABC',
    ])('nor does %s', async (href) => expect(await use(href)).toBe(false))
    test('the terms still open', async () =>
      expect(await use('https://www.google.com/intl/en-US_US/help/terms_maps.html')).toBe(true))
    test('looking around and walking are left alone', async () => {
      await shared.takePanorama(box(), { start })
      const event = new MouseEvent('click', { bubbles: true, cancelable: true })
      document.querySelector('[data-testid=street-view]').dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
    })
  })
  test('a round that ends while it loads is not shown', async () => {
    const taking = shared.takePanorama(box(), { start })
    const second = shared.takePanorama(box(), { start: next })
    expect((await taking).panorama).toBeNull()
    expect((await second).panorama.getPano()).toBe('10,10')
  })
})

describe('drawing on the map', () => {
  // Google can animate everything but moveCamera, and animated zooms and pans can be dizzying.
  const map = () => ({
    setCenter: vi.fn(), setZoom: vi.fn(), panBy: vi.fn(), panTo: vi.fn(), fitBounds: vi.fn(), moveCamera: vi.fn(),
    getDiv: () => ({ clientWidth: 1000, clientHeight: 800 }),
  })
  const animated = (m) => [m.setCenter, m.setZoom, m.panBy, m.panTo, m.fitBounds].flatMap((fn) => fn.mock.calls)
  let helpers
  beforeEach(async () => (helpers = await import('../../src/lib/mapHelpers')))
  test('markers and lines go on the map', async () => {
    const m = map()
    expect(await helpers.addMarker(m, { lat: 1, lng: 2 }, { color: 'red', title: 'Here' })).toMatchObject({ map: m, position: { lat: 1, lng: 2 }, title: 'Here' })
    expect(await helpers.addGuessLine(m, 'a', 'b')).toMatchObject({ map: m, path: ['a', 'b'] })
  })
  test('fitting jumps straight to the view, with no animated zoom or pan', async () => {
    const m = map()
    const paris = { lat: 48, lng: 2 }
    await helpers.fitTo(m, [paris], { bottom: 260 })
    expect(m.moveCamera).toHaveBeenLastCalledWith({ zoom: 5, center: { lat: expect.any(Number), lng: expect.closeTo(2, 5) } })
    expect(m.moveCamera.mock.lastCall[0].center.lat).toBeLessThan(48) // the point sits above the middle, clear of the card
    await helpers.fitTo(m, [paris, { lat: 40, lng: -83 }], { padding: { top: 60, left: 540, right: 40, bottom: 60 } })
    expect(m.moveCamera).toHaveBeenCalledTimes(2)
    expect(animated(m)).toEqual([])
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
