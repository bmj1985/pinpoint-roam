import { comparePlaces } from './places'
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

/** Bonuses in No move rounds, added before speed counts. */
export const COUNTRY_BONUS = 200
/** The right continent earns back this share of the points lost to distance. */
export const CONTINENT_SHARE = 0.1

/**
 * Which scoring rules a game uses, saved with each challenge so its scores
 * stay comparable: 2 adds the No move bonuses. Older challenges have none.
 */
export const SCORING_VERSION = 2
export const hasBonuses = ({ movement, scoring } = {}) => movement === NO_MOVE && scoring >= 2

/** The most one round can earn under a game's settings. */
export const maxRoundScore = (settings) => MAX_ROUND_SCORE + (hasBonuses(settings) ? COUNTRY_BONUS : 0)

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
 * Scores a round's distance, bonuses and speed. No move rounds return the
 * parts for the result screens: { score, distanceScore, continentBonus,
 * countryBonus, seconds, multiplier }; a bonus that wasn't earned is left out.
 */
export function scoreGuess(km, settings = {}, seconds = 0, { rightContinent, rightCountry } = {}) {
  const distanceScore = scoreForDistance(km)
  if (settings.movement !== NO_MOVE) return { score: distanceScore }
  const bonuses = {}
  if (hasBonuses(settings)) {
    const back = Math.round((MAX_ROUND_SCORE - distanceScore) * CONTINENT_SHARE)
    if (rightContinent && back) bonuses.continentBonus = back
    if (rightCountry) bonuses.countryBonus = COUNTRY_BONUS
  }
  const limit = settings.timeLimit || NO_MOVE_TIME_LIMIT
  const taken = Math.min(FREE_LOOK_SECONDS + limit, Math.max(0, Math.round(seconds)))
  const multiplier = speedMultiplier(taken, limit)
  const before = distanceScore + (bonuses.continentBonus ?? 0) + (bonuses.countryBonus ?? 0)
  return { score: Math.round(before * multiplier), distanceScore, ...bonuses, seconds: taken, multiplier }
}

/** Works out a guess's full result: its distance, and its score with any bonuses. */
export async function judgeGuess(guess, answer, settings, seconds) {
  const distanceKm = haversineKm(guess, answer)
  const places = hasBonuses(settings)
    ? await comparePlaces(settings.region, guess, answer).catch(() => ({})) // no outlines, no bonuses
    : {}
  return { distanceKm, ...scoreGuess(distanceKm, settings, seconds, places) }
}

export function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`
  if (km < 100) return `${km.toFixed(1)} km`
  return `${Math.round(km).toLocaleString()} km`
}
