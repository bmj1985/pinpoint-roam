import { loadGoogleMaps } from './googleMaps'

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
 * sets every side instead.
 */
export async function fitTo(map, points, { bottom = 60, padding } = {}) {
  const pad = padding ?? { top: 60, left: 40, right: 40, bottom }
  const maps = await loadGoogleMaps()
  const { LatLngBounds } = await maps.importLibrary('core')
  if (points.length === 1) {
    map.setCenter(points[0])
    map.setZoom(5)
    // Nudge the point into the middle of the space the card leaves clear.
    map.panBy(Math.min(0, pad.right - pad.left) / 2, Math.max(0, pad.bottom - pad.top) / 2)
    return
  }
  const bounds = new LatLngBounds()
  points.forEach((p) => bounds.extend(p))
  map.fitBounds(bounds, pad)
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

export const COLORS = { guess: '#f59e0b', answer: '#0f766e' }
