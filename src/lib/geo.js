const EARTH_RADIUS_KM = 6371

const toRad = (deg) => (deg * Math.PI) / 180

/** Great-circle distance in kilometres between two { lat, lng } points. */
export function haversineKm(a, b) {
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

export const MAX_ROUND_SCORE = 5000

/**
 * Exponential falloff: a perfect guess earns 5000 points, about 2000 km away
 * earns roughly a third, and anything near the antipode earns close to zero.
 * Guesses within 25 m are treated as perfect.
 */
export function scoreForDistance(km, scaleKm = 2000) {
  if (km <= 0.025) return MAX_ROUND_SCORE
  return Math.round(MAX_ROUND_SCORE * Math.exp(-km / scaleKm))
}

export function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`
  if (km < 100) return `${km.toFixed(1)} km`
  return `${Math.round(km).toLocaleString()} km`
}
