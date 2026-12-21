/**
 * Finds a Google Street View photo to show each famous landmark from. Used
 * by scripts/build-famous-places.mjs, which turns the hand-kept list in
 * famousLandmarks.json into famousPlaces.json. A landmark there has:
 *   id, name, city, country, lat, lng   the landmark itself
 *   min     metres: stand at least this far away, so the whole of it is in view (default 30)
 *   view    [lat, lng]: stand as near here as possible instead (a lookout, the far bank)
 *   target  [lat, lng]: face here instead of the landmark's own point
 *   pitch   degrees to look up (or down, negative) at the start (default 0)
 */

const RAD = Math.PI / 180
const M_PER_DEGREE = 111_200
const DEFAULT_MIN = 30
/** How far past `min` (or from `view`) a photo can be and still count. */
const REACH = 250
const VIEW_REACH = 60
const BEARINGS = 8

const metres = (a, b) => {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2
  return 2 * 6371e3 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** The point `distance` metres from `from` towards `bearing` (degrees clockwise from north). */
function offset(from, distance, bearing) {
  return {
    lat: from.lat + (distance / M_PER_DEGREE) * Math.cos(bearing * RAD),
    lng: from.lng + (distance / (M_PER_DEGREE * Math.cos(from.lat * RAD))) * Math.sin(bearing * RAD),
  }
}

/** Degrees clockwise from north, from one point to another. */
export function headingTo(from, to) {
  const y = Math.sin((to.lng - from.lng) * RAD) * Math.cos(to.lat * RAD)
  const x = Math.cos(from.lat * RAD) * Math.sin(to.lat * RAD) -
    Math.sin(from.lat * RAD) * Math.cos(to.lat * RAD) * Math.cos((to.lng - from.lng) * RAD)
  return ((Math.atan2(y, x) / RAD) % 360 + 360) % 360
}

const point = ([lat, lng]) => ({ lat, lng })
const ring = (centre, distances) =>
  distances.flatMap((d) => Array.from({ length: BEARINGS }, (_, i) => offset(centre, d, (360 / BEARINGS) * i)))

/**
 * Points to ask Google about, each with a small search circle (see
 * SEARCH_RADIUS). Google only answers with the nearest photo, and people's
 * own photos often hide its own near famous places, so it's asked many times.
 */
export function viewPoints(landmark) {
  if (landmark.view) {
    const stand = point(landmark.view)
    return [stand, ...ring(stand, [20, 40])]
  }
  const min = landmark.min ?? DEFAULT_MIN
  return ring(landmark, [min + 10, min + 50, min + 120])
}

/** The search circle for each point, in metres. */
export const SEARCH_RADIUS = 40

/**
 * The best of the photos found: Google's own, at least `min` away and
 * nearest the landmark, or nearest the `view` spot. Null if none will do.
 * Each photo: { pano, lat, lng, google }.
 */
export function chooseView(landmark, panos) {
  const ours = panos.filter((p) => p.google)
  if (landmark.view) {
    const stand = point(landmark.view)
    const near = ours.map((p) => [metres(stand, p), p]).filter(([d]) => d <= VIEW_REACH)
    return near.sort((a, b) => a[0] - b[0])[0]?.[1] ?? null
  }
  const min = landmark.min ?? DEFAULT_MIN
  const fit = ours.map((p) => [metres(landmark, p), p]).filter(([d]) => d >= min && d <= min + REACH)
  return fit.sort((a, b) => a[0] - b[0])[0]?.[1] ?? null
}

/** A playable place: the photo, facing the landmark (or its target). */
export function toPlace(landmark, spot) {
  const { id, name, city, country } = landmark
  const facing = landmark.target ? point(landmark.target) : landmark
  return {
    id, name, city, country,
    panoId: spot.pano, lat: spot.lat, lng: spot.lng,
    heading: Math.round(headingTo(spot, facing)) % 360,
    pitch: landmark.pitch ?? 0,
  }
}
