import { calmOptions, calmSteps, calmZoom } from './calmMotion'
import { loadGoogleMaps } from './googleMaps'
import { MAP_ID } from './mapHelpers'
import { count } from './usage'

/**
 * One Google map for the whole visit. Google bills every `new Map()` as a map
 * load, so instead of a new map for each guess, result and summary screen,
 * the game keeps one and moves its element into whichever screen needs it.
 * Taking it clears what the last screen drew.
 */

const DEFAULTS = {
  mapId: MAP_ID,
  // Back to a plain map on every screen; only the end-of-game maps offer Satellite.
  mapTypeId: 'roadmap',
  // Street View's figure only where the answers are out: see explore() in mapHelpers.
  streetViewControl: false,
  center: { lat: 20, lng: 0 },
  zoom: 1,
  minZoom: 1,
  disableDefaultUI: true,
  zoomControl: true,
  clickableIcons: false,
  gestureHandling: 'greedy',
  draggableCursor: 'crosshair',
}

/** Counts real map loads, for checking that the game stays at one. */
export const mapLoads = { count: 0 }

let mapPromise
let element
let showZoomButtons
let current = null
let drawn = []
let listeners = []

function getMap() {
  if (!mapPromise) {
    element = document.createElement('div')
    element.style.cssText = 'position:absolute;inset:0'
    mapPromise = loadGoogleMaps()
      .then((maps) => maps.importLibrary('maps'))
      .then(async ({ Map }) => {
        const { ControlPosition } = await coreLibrary()
        mapLoads.count++
        count({ maps: 1 })
        const map = new Map(element, DEFAULTS)
        showZoomButtons = calmZoom(map, element, ControlPosition.RIGHT_BOTTOM)
        calmSteps(map.getStreetView(), element)
        return map
      })
    mapPromise.catch(() => (mapPromise = undefined))
  }
  return mapPromise
}

const coreLibrary = () => loadGoogleMaps().then((maps) => maps.importLibrary('core'))

let parking

function holder() {
  if (!parking) {
    parking = document.createElement('div')
    parking.setAttribute('aria-hidden', 'true')
    parking.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1'
    document.body.append(parking)
  }
  return parking
}

const hide = (o) => (o.setMap ? o.setMap(null) : (o.map = null))

function clear(map) {
  drawn.forEach(hide)
  drawn = []
  for (const l of listeners) l.remove()
  listeners = []
  map.data.forEach((f) => map.data.remove(f))
  map.data.setStyle({})
  // Close Street View if the last screen left while someone was exploring.
  if (map.getStreetView().getVisible()) map.getStreetView().setVisible(false)
}


/**
 * Puts the map in `container` (which should be position: relative or absolute)
 * and resets it with `options`. Resolves with a session to draw through; call
 * release() when the screen goes away. Anything a screen adds after letting
 * go is removed straight away, so a slow screen can't draw on the next one.
 */
export async function takeMap(container, options = {}) {
  current?.release()
  const session = {
    active: true,
    map: null,
    /** Keeps track of a marker or line, so the next screen can clear it. */
    keep(o) {
      if (session.active) drawn.push(o)
      else hide(o)
      return o
    },
    /** Adds a map event listener that the next screen will remove. */
    listen(event, handler) {
      if (session.active) listeners.push(session.map.addListener(event, handler))
    },
    /** Calls fn(true) when the map's own Street View opens and fn(false) when it closes. */
    watchStreetView(fn) {
      if (!session.active) return
      const streetView = session.map.getStreetView()
      listeners.push(streetView.addListener('visible_changed', () => fn(streetView.getVisible())))
    },
    /** Call before the screen's element leaves the page (onBeforeUnmount). */
    release() {
      if (!session.active) return
      session.active = false
      if (current !== session) return
      current = null
      // Park the map in a hidden full-screen holder rather than let it leave
      // the page with the screen: a map taken off the page doesn't redraw
      // properly when it comes back.
      holder().append(element)
    },
  }
  current = session
  session.map = await getMap()
  if (session.active) {
    clear(session.map)
    // Back to the whole world with a jump: given to setOptions, the zoom and centre could glide there.
    const { center, zoom, streetViewCorner = 'RIGHT_TOP', ...rest } = { ...DEFAULTS, ...calmOptions(), ...options }
    // The figure goes in a corner the screen keeps free of its own buttons.
    if (rest.streetViewControl) rest.streetViewControlOptions = { position: (await coreLibrary()).ControlPosition?.[streetViewCorner] }
    if (!session.active) return session
    session.map.setOptions(rest)
    showZoomButtons()
    session.map.moveCamera({ center, zoom })
    container.append(element)
  }
  return session
}
