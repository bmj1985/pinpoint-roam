import { loadGoogleMaps } from './googleMaps'
import { cameraFor } from './camera'

export const MAP_ID = import.meta.env.VITE_GOOGLE_MAP_ID || 'DEMO_MAP_ID'

/** Builds a coloured pin element for an AdvancedMarkerElement. */
export async function makePin({ color, label = '' }) {
  const maps = await loadGoogleMaps()
  const { PinElement } = await maps.importLibrary('marker')
  return new PinElement({ background: color, borderColor: '#1f2937', glyphColor: '#fff', glyph: label })
}

export async function addMarker(map, position, { color, label, title } = {}) {
  const maps = await loadGoogleMaps()
  const { AdvancedMarkerElement } = await maps.importLibrary('marker')
  const pin = await makePin({ color, label })
  return new AdvancedMarkerElement({ map, position, title, content: pin.element ?? pin })
}

export async function addGuessLine(map, from, to) {
  const maps = await loadGoogleMaps()
  const { Polyline } = await maps.importLibrary('maps')
  return new Polyline({
    map,
    path: [from, to],
    geodesic: true,
    strokeOpacity: 0,
    icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#1f2937', scale: 3 }, offset: '0', repeat: '14px' }],
  })
}

/**
 * Fits the map to the points. `bottom` keeps that many pixels at the bottom
 * clear, for a card drawn over the map; `padding` ({ top, left, right, bottom })
 * sets every side instead. Jumps straight there: Google's own fitBounds, setZoom
 * and panBy can animate the move, which can be dizzying.
 */
export async function fitTo(map, points, { bottom = 60, padding, fillHeight = false } = {}) {
  const pad = padding ?? { top: 60, left: 40, right: 40, bottom }
  const el = map.getDiv()
  const size = { width: el?.clientWidth || window.innerWidth, height: el?.clientHeight || window.innerHeight }
  map.moveCamera(cameraFor(points, size, pad, { fillHeight }))
}

/**
 * How much of the map's bottom a card covers, plus a margin. Capped so a tall
 * card (like the leaderboard) still leaves room to show the points.
 */
export function cardClearance(card, mapEl) {
  if (!card || !mapEl) return 60
  const mapRect = mapEl.getBoundingClientRect()
  const covered = mapRect.bottom - card.getBoundingClientRect().top
  return Math.round(Math.min(Math.max(60, covered + 40), mapRect.height * 0.6))
}

/**
 * takeMap options for the screens after a round, once the answer is out:
 * no crosshair, and Street View's figure to drop anywhere and look around,
 * in a top corner ('RIGHT_TOP' or 'LEFT_TOP') kept free for it.
 */
export const explore = (corner) => ({ draggableCursor: null, streetViewControl: true, streetViewCorner: corner })

export const COLORS = { guess: '#f59e0b', answer: '#0f766e' }
