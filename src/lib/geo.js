import { FREE_LOOK_SECONDS, NO_MOVE, NO_MOVE_TIME_LIMIT } from './movement'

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

/**
 * How much of the distance score a No move guess keeps: all of it during the
 * free look, then falling evenly to half at the time limit. Rounded to two
 * decimals so the sum shown to players adds up.
 */
export function speedMultiplier(seconds, limit) {
  const used = Math.min(1, Math.max(0, (seconds - FREE_LOOK_SECONDS) / limit))
  return Math.round((1 - 0.5 * used) * 100) / 100
}

/**
 * Scores a guess made `seconds` into the round. No move rounds also count
 * speed, and return the parts for the result screens:
 * { score, distanceScore, seconds, multiplier }.
 */
export function scoreGuess(km, { movement, timeLimit } = {}, seconds = 0) {
  const distanceScore = scoreForDistance(km)
  if (movement !== NO_MOVE) return { score: distanceScore }
  const limit = timeLimit || NO_MOVE_TIME_LIMIT
  const taken = Math.min(FREE_LOOK_SECONDS + limit, Math.max(0, Math.round(seconds)))
  const multiplier = speedMultiplier(taken, limit)
  return { score: Math.round(distanceScore * multiplier), distanceScore, seconds: taken, multiplier }
}

export function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`
  if (km < 100) return `${km.toFixed(1)} km`
  return `${Math.round(km).toLocaleString()} km`
}
