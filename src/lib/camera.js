/**
 * Works out where a map's camera should be to show some points, so the game
 * can jump there with map.moveCamera. Google's own fitBounds, setZoom, panBy
 * and the like may glide or zoom there instead, and that motion can be dizzying.
 */

/** A lone point (a round with no guess) is shown at this zoom: its part of the continent. */
export const ONE_POINT_ZOOM = 5
/** The closest a fit goes, about a town across, so a guess right on the spot still shows where it is. */
export const MAX_FIT_ZOOM = 14
/** The whole world; the map's own lowest zoom (see sharedMap.js). */
const MIN_ZOOM = 1

// Google's map projection (Web Mercator): the world is a square 256 × 2^zoom pixels on a side.
const TILE = 256
const MAX_LAT = 85.0511
const RAD = Math.PI / 180
const mercatorX = (lng) => (lng + 180) / 360
const mercatorY = (lat) => {
  const sin = Math.sin(Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * RAD)
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)
}
const latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * Math.max(0, Math.min(1, y))))) / RAD
const lngOf = (x) => ((((x * 360) % 360) + 360) % 360) - 180

/** The narrowest stretch of longitudes holding every point, as { west, span } in degrees: the short way round the date line. */
function lngRange(points) {
  const lngs = points.map((p) => ((((p.lng + 180) % 360) + 360) % 360) - 180).sort((a, b) => a - b)
  let widest = lngs[0] + 360 - lngs[lngs.length - 1] // the gap across the date line
  let west = lngs[0]
  for (let i = 1; i < lngs.length; i++) {
    if (lngs[i] - lngs[i - 1] > widest) {
      widest = lngs[i] - lngs[i - 1]
      west = lngs[i]
    }
  }
  return { west, span: 360 - widest }
}

/**
 * The camera ({ center, zoom }) that shows every point ({ lat, lng }) on a map
 * of `size` ({ width, height } in pixels), as large as fits inside `padding`
 * ({ top, left, right, bottom }: room for the cards drawn over the map). One
 * point sits in the middle of that space at ONE_POINT_ZOOM.
 *
 * fillHeight (for a tall phone map): never zoom out so far that the world is
 * shorter than the map, which leaves grey above and below. Points far apart
 * then run off the sides, and the map can be dragged sideways to them.
 */
export function cameraFor(points, size, padding, { fillHeight = false } = {}) {
  const { top, left, right, bottom } = padding
  const { west, span } = lngRange(points)
  const ys = points.map((p) => mercatorY(p.lat))
  const north = Math.min(...ys)
  const south = Math.max(...ys)
  const across = span / 360
  const down = south - north

  let zoom = ONE_POINT_ZOOM
  if (points.length > 1) {
    const room = { width: Math.max(50, size.width - left - right), height: Math.max(50, size.height - top - bottom) }
    const fit = Math.log2(Math.min(room.width / (TILE * across), room.height / (TILE * down)))
    // Rounded down a touch, so a point never lands a pixel outside.
    zoom = Math.max(MIN_ZOOM, Math.min(MAX_FIT_ZOOM, Math.floor(fit * 100) / 100))
  }
  const fill = Math.ceil(Math.log2(size.height / TILE) * 100) / 100
  const filling = fillHeight && zoom < fill
  if (filling) zoom = fill
  // The middle of the points goes in the middle of the clear space, not of the map.
  const world = TILE * 2 ** zoom
  let y = (north + south) / 2 + (bottom - top) / 2 / world
  // Filling, the view keeps inside the world from top to bottom.
  if (filling) y = Math.max(size.height / 2 / world, Math.min(1 - size.height / 2 / world, y))
  return {
    zoom,
    center: {
      lat: latOf(y),
      lng: lngOf(mercatorX(west) + across / 2 + (right - left) / 2 / world),
    },
  }
}

/** Google's closest zoom for a plain map. */
const MAX_ZOOM = 21

/**
 * The camera one whole zoom level in (1) or out (-1) from `camera`, for a
 * single jump. The spot `offset` ({ x, y }, pixels right of and below the
 * middle) stays where it is.
 */
export function zoomStep({ center, zoom }, by, { offset = { x: 0, y: 0 }, min = MIN_ZOOM } = {}) {
  const next = Math.max(min, Math.min(MAX_ZOOM, Math.round(zoom + by)))
  const shift = 1 / (TILE * 2 ** zoom) - 1 / (TILE * 2 ** next)
  return {
    zoom: next,
    center: { lat: latOf(mercatorY(center.lat) + offset.y * shift), lng: lngOf(mercatorX(center.lng) + offset.x * shift) },
  }
}
