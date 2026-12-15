import { comparePlaces } from './places'
import { FREE_LOOK_SECONDS, NO_MOVE, speedCounts, speedMultiplier } from './movement'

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
/** How quickly points fall with distance: this far away keeps 1/e of them, about 37%. */
export const DISTANCE_SCALE_KM = 2000

/** Taken off a round after speed; a round never drops below 0. */
export const COUNTRY_PENALTY = 200
export const CONTINENT_PENALTY = 300

/**
 * In No move World games, a pin near the right latitude earns a bonus, however
 * far off it is east or west: `most` points for exactly right, less `perDegree`
 * for each degree off, and nothing past `range` degrees. It's added last, so
 * penalties can't take it away, but never past MAX_ROUND_SCORE.
 */
export const LATITUDE = { most: 300, perDegree: 20, range: 10 }
export const latitudePoints = (off) =>
  off <= LATITUDE.range ? Math.round(LATITUDE.most - LATITUDE.perDegree * off) : 0

/** Bonuses in older No move challenges (scoring 2), added before speed counts. */
export const COUNTRY_BONUS = 200
/** The right continent earns back this share of the points lost to distance. */
export const CONTINENT_SHARE = 0.1

/**
 * Which scoring rules a game uses, saved with each challenge so its scores
 * stay comparable. For No move rounds, 2 has bonuses for the right country and
 * continent, and 3 has penalties for the wrong ones. 4 has the penalties in
 * every game, and speed as a setting. 5 adds the latitude bonus to No move
 * World games. Older challenges have none of these.
 */
export const SCORING_VERSION = 5
export const hasBonuses = ({ movement, scoring } = {}) => movement === NO_MOVE && scoring === 2
export const hasPenalties = ({ movement, scoring } = {}) => scoring >= 4 || (movement === NO_MOVE && scoring === 3)
export const hasLatitudeBonus = ({ movement, region, scoring } = {}) => movement === NO_MOVE && region === 'world' && scoring >= 5
/** Whether a game needs to know which country a pin is in. */
export const usesPlaces = (settings) => hasBonuses(settings) || hasPenalties(settings)

/** One line on how places count in a game. */
function placeHint(settings) {
  const place = settings.region === 'usa' ? 'state' : 'country'
  const world = settings.region === 'world'
  if (hasPenalties(settings))
    return `The wrong ${place} costs ${COUNTRY_PENALTY} points${world ? `, and the wrong continent ${CONTINENT_PENALTY} more` : ''}.`
  if (hasBonuses(settings)) return `The right ${place}${world ? ' or continent' : ''} earns a bonus.`
  return ''
}

/** A short description of a game's rules, for the settings screens. */
export const gameHint = (settings) =>
  [
    settings.movement === NO_MOVE && 'Look all around from one spot.',
    speedCounts(settings) &&
      `After a ${FREE_LOOK_SECONDS}-second free look, the faster you guess, the more you score.`,
    placeHint(settings),
    hasLatitudeBonus(settings) && `A pin within ${LATITUDE.range}° of the right latitude earns ${latitudePoints(LATITUDE.range)} to ${LATITUDE.most}.`,
  ].filter(Boolean).join(' ')

/** The most one round can earn under a game's settings. */
export const maxRoundScore = (settings) => MAX_ROUND_SCORE + (hasBonuses(settings) ? COUNTRY_BONUS : 0)

/** Points after the latitude bonus, if there is one to add. */
const withLatitude = (points, bonus) => (bonus ? Math.min(MAX_ROUND_SCORE, points + bonus) : points)

/** The most a perfect guess could earn when `share` of its points are left after speed. */
export const mostPoints = (settings, share) =>
  withLatitude(Math.round(maxRoundScore(settings) * share), hasLatitudeBonus(settings) && LATITUDE.most)

/**
 * Exponential falloff: a perfect guess earns 5000 points, about 2000 km away
 * earns roughly a third, and anything near the antipode earns close to zero.
 * Guesses within 25 m are treated as perfect.
 */
export function scoreForDistance(km) {
  if (km <= 0.025) return MAX_ROUND_SCORE
  return Math.round(MAX_ROUND_SCORE * Math.exp(-km / DISTANCE_SCALE_KM))
}

/**
 * Scores a round's distance, speed, and bonuses or penalties. Rounds where
 * more than distance can count return the parts for the result screens:
 * { score, distanceScore, seconds, multiplier } plus any of continentBonus,
 * countryBonus, continentPenalty, countryPenalty and latitudeBonus that
 * applied; seconds and multiplier are left out if speed doesn't count.
 * Nothing is taken off unless the place is known to be wrong, so a failed
 * lookup costs no points. latitudeBonus is what was really added, which can be
 * less than was earned in a round near the maximum; it comes with latitudeOff,
 * in degrees to one decimal.
 */
export function scoreGuess(km, settings = {}, seconds = 0, { rightContinent, rightCountry, latitudeOff } = {}) {
  const distanceScore = scoreForDistance(km)
  if (!usesPlaces(settings) && !speedCounts(settings)) return { score: distanceScore }
  const bonuses = {}
  if (hasBonuses(settings)) {
    const back = Math.round((MAX_ROUND_SCORE - distanceScore) * CONTINENT_SHARE)
    if (rightContinent && back) bonuses.continentBonus = back
    if (rightCountry) bonuses.countryBonus = COUNTRY_BONUS
  }
  const speed = {}
  if (speedCounts(settings)) {
    speed.seconds = Math.min(FREE_LOOK_SECONDS + settings.timeLimit, Math.max(0, Math.round(seconds)))
    speed.multiplier = speedMultiplier(speed.seconds, settings.timeLimit)
  }
  const before = distanceScore + (bonuses.continentBonus ?? 0) + (bonuses.countryBonus ?? 0)
  const penalties = {}
  if (hasPenalties(settings)) {
    if (rightCountry === false) penalties.countryPenalty = COUNTRY_PENALTY
    if (settings.region === 'world' && rightContinent === false) penalties.continentPenalty = CONTINENT_PENALTY
  }
  const off = (penalties.countryPenalty ?? 0) + (penalties.continentPenalty ?? 0)
  const points = Math.max(0, Math.round(before * (speed.multiplier ?? 1)) - off)
  const off10 = Math.round(latitudeOff * 10) / 10 // as shown to players, so they can check the sum
  const score = withLatitude(points, hasLatitudeBonus(settings) && latitudePoints(off10))
  const latitude = score > points ? { latitudeBonus: score - points, latitudeOff: off10 } : {}
  return { score, distanceScore, ...bonuses, ...penalties, ...speed, ...latitude }
}

/** Whether a round's score is more than its distance score, so there's a sum to show. */
export const hasSum = (round) =>
  Boolean(round?.multiplier != null || round?.countryPenalty || round?.continentPenalty || round?.latitudeBonus)

/** Works out a guess's full result: its distance, and its score. */
export async function judgeGuess(guess, answer, settings, seconds) {
  const distanceKm = haversineKm(guess, answer)
  const places = usesPlaces(settings)
    ? await comparePlaces(settings.region, guess, answer).catch(() => ({})) // no outlines, only distance and speed count
    : {}
  return { distanceKm, ...scoreGuess(distanceKm, settings, seconds, { ...places, latitudeOff: Math.abs(guess.lat - answer.lat) }) }
}

export function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`
  if (km < 100) return `${km.toFixed(1)} km`
  return `${Math.round(km).toLocaleString()} km`
}
