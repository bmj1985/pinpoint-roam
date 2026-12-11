import { loadGoogleMaps } from './googleMaps'

export const MAP_ID = import.meta.env.VITE_GOOGLE_MAP_ID || 'DEMO_MAP_ID'

/** Creates a Google dynamic map with the game's default options. */
export async function createMap(el, options = {}) {
  const maps = await loadGoogleMaps()
  const { Map } = await maps.importLibrary('maps')
  return new Map(el, {
    mapId: MAP_ID,
    center: { lat: 20, lng: 0 },
    zoom: 1,
    minZoom: 1,
    disableDefaultUI: true,
    zoomControl: true,
    clickableIcons: false,
    gestureHandling: 'greedy',
    draggableCursor: 'crosshair',
    ...options,
  })
}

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

export async function fitTo(map, points) {
  const maps = await loadGoogleMaps()
  const { LatLngBounds } = await maps.importLibrary('core')
  if (points.length === 1) {
    map.setCenter(points[0])
    map.setZoom(5)
    return
  }
  const bounds = new LatLngBounds()
  points.forEach((p) => bounds.extend(p))
  map.fitBounds(bounds, 60)
}

export const COLORS = { guess: '#f59e0b', answer: '#0f766e' }
