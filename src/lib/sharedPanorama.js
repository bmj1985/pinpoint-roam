import { loadGoogleMaps } from './googleMaps'
import { haversineKm } from './geo'
import { stepWithKeys } from './stepKeys'
import { count } from './usage'

/**
 * One Street View viewer for the whole visit, like the map in sharedMap.js.
 * Google bills each new StreetViewPanorama as a panorama load, so the game
 * keeps one and moves it to each round's spot.
 */

/** Counts viewers created, for checking that the game stays at one. */
export const panoramaLoads = { count: 0 }

// Keys Street View uses to step forwards and back.
const MOVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'w', 'W', 's', 'S'])
// A pano this close to the start is the same spot under another id.
const SAME_SPOT_KM = 0.003

/**
 * Whether a link of Google's opens the spot being guessed: its logo (Google
 * Maps, right there) and "Report a problem" (which names the photo). Its terms
 * open as usual.
 */
function givesAway(link) {
  try {
    const { hostname, pathname } = new URL(link.href)
    return hostname.startsWith('maps.google.') || /^\/(maps|local\/imagery)(\/|$)/.test(pathname)
  } catch {
    return false
  }
}
/** The logo has to stay as Google draws it, so the link is stopped, not hidden. */
function stopSpotLinks(e) {
  const link = e.target.closest?.('a[href]')
  if (!link || !givesAway(link)) return
  e.preventDefault()
  e.stopPropagation()
}

let panorama
let element
let current = null
let goTo

function create({ StreetViewPanorama, StreetViewService }, options) {
  element = document.createElement('div')
  element.style.cssText = 'position:absolute;inset:0'
  element.addEventListener(
    'keydown',
    (e) => {
      if (current?.locked && MOVE_KEYS.has(e.key)) {
        e.stopPropagation()
        e.preventDefault()
      }
    },
    true,
  )
  // A click or Enter, the middle button, a long press or right-click (copy link), and dragging it to a tab.
  for (const type of ['click', 'auxclick', 'contextmenu', 'dragstart']) element.addEventListener(type, stopSpotLinks, true)
  element.style.setProperty('-webkit-touch-callout', 'none') // iPhones have no contextmenu event
  panoramaLoads.count++
  count({ viewers: 1 })
  panorama = new StreetViewPanorama(element, options)
  const service = new StreetViewService() // its lookups are free
  const linksOf = async (pano) => (await service.getPanorama({ pano })).data.links
  goTo = stepWithKeys(panorama, element, linksOf, () => current)
  panorama.addListener('position_changed', () => {
    const at = panorama.getPosition()
    if (!current || !at) return
    const km = haversineKm({ lat: at.lat(), lng: at.lng() }, current.start)
    // In a locked round nothing should move the viewer; if something does, go back.
    if (current.locked && panorama.getPano() !== current.start.panoId && km > SAME_SPOT_KM) {
      panorama.setPano(current.start.panoId)
      return
    }
    reveal()
  })
}

/** Shows the viewer once it has left the last round's spot. */
function reveal() {
  if (element) element.style.opacity = '1'
}

let parking

/** A hidden, full-screen place on the page for the viewer between rounds. */
function holder() {
  if (!parking) {
    parking = document.createElement('div')
    parking.setAttribute('aria-hidden', 'true')
    parking.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1'
    document.body.append(parking)
  }
  return parking
}

/**
 * Puts the viewer in `container` at `start` ({ panoId, lat, lng }) with the
 * given options. `locked` keeps it on that spot: it can turn and zoom but not
 * move. Resolves with a session holding the panorama; call release() before
 * the container leaves the page.
 */
export async function takePanorama(container, { start, locked = false, options = {} }) {
  current?.release()
  const session = {
    active: true,
    panorama: null,
    start,
    locked,
    /** Jumps to a pano, even in the middle of a step. */
    goTo: (pano) => session.active && session.panorama && goTo(pano),
    release() {
      if (!session.active) return
      session.active = false
      if (current !== session) return
      current = null
      if (element) holder().append(element)
    },
  }
  current = session
  const maps = await loadGoogleMaps()
  const library = await maps.importLibrary('streetView')
  if (!session.active) return session

  const all = { ...options, pano: start.panoId, linksControl: !locked, clickToGo: !locked }
  if (!panorama) create(library, all)
  else {
    // Keep the last round's picture hidden until the new one arrives.
    if (panorama.getPano() !== start.panoId) {
      element.style.opacity = '0'
      setTimeout(reveal, 3000)
    }
    panorama.setOptions(all)
  }
  container.append(element)
  session.panorama = panorama
  return session
}
