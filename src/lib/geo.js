import { units } from './settings'
import { FAMOUS } from './famous'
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

/**
 * In scoring 8, 10, 12 and 14 to 16 that distance goes by the round's time limit, so a short round
 * forgives more and a long one less: DISTANCE_SCALE_KM × √(USUAL_SECONDS ÷ limit).
 * Rounds of USUAL_SECONDS score as they always have. Limits past
 * LONGEST_SECONDS, and no limit, count as that long. Limits under
 * SHORTEST_SECONDS count as that, or a pin anywhere would earn a lot: 10
 * seconds would give a random one about 2,200 points, not 800.
 */
export const USUAL_SECONDS = 300
export const LONGEST_SECONDS = 3600
export const SHORTEST_SECONDS = 60
export const scalesWithTime = ({ scoring } = {}) => [8, 10, 12, 14, 15, 16].includes(scoring)
export const countedSeconds = ({ timeLimit } = {}) =>
  Math.min(Math.max(Number(timeLimit) || LONGEST_SECONDS, SHORTEST_SECONDS), LONGEST_SECONDS)
export const distanceScale = (settings) =>
  scalesWithTime(settings) ? DISTANCE_SCALE_KM * Math.sqrt(USUAL_SECONDS / countedSeconds(settings)) : DISTANCE_SCALE_KM

/**
 * In scoring 15 and 16 rounds longer than USUAL_SECONDS also take more off close misses and less off far ones, so good
 * players' scores spread out: distance ÷ scale is raised to this power, √(USUAL_SECONDS ÷ limit), which
 * reaches its lowest at 20 minutes. Otherwise it's 1, which changes nothing.
 */
export const LOWEST_POWER = 0.5
export const bendsWithTime = ({ scoring } = {}) => scoring === 15 || scoring === 16
export const distancePower = (settings) =>
  bendsWithTime(settings) ? Math.min(1, Math.max(LOWEST_POWER, Math.sqrt(USUAL_SECONDS / countedSeconds(settings)))) : 1
/** With that curve only a pin within inches would round to 5,000, so any this close gets it. */
const FULL_POINTS_KM = 0.04572 // 150 feet

/** Taken off a round after speed in challenges made with scoring 3 to 5; a round never drops below 0. */
export const COUNTRY_PENALTY = 200
export const CONTINENT_PENALTY = 300

/**
 * In No move World games with scoring 5, a pin in the wrong country or continent but near the
 * right latitude earns a bonus, however far off it is east or west: `most` points for exactly right, less `perDegree`
 * for each degree off, and nothing past `range` degrees. It's added last, and
 * never gives back more than the penalties, so a wrong place can't pay off.
 */
export const LATITUDE = { most: 500, perDegree: 40, range: 10 }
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
 * World games. 6 drops the penalties and the latitude bonus again, so only
 * distance and speed count. 7 makes speed weigh less: a guess at the buzzer
 * keeps 70% instead of half. 8 makes the time limit set how much a miss is
 * forgiven (distanceScale). 9 and 10 are 7 and 8 with speed weighing more again: a guess at the
 * buzzer keeps half. 11 and 12 are 7 and 8 with speed falling along a steep curve, to a quarter.
 * 13 and 14 are 7 and 8 with a gentler curve, to a tenth. 15 and 16 are 8 and 14 with close misses costing
 * more in long rounds (distancePower). Only games where speed counts use 9 to 14 and 16, and
 * only the test site ever made ones with 9 to 12. The first challenges have none of these.
 */
/**
 * Where a new game's time limit sets how much a miss is forgiven (scoring 8 or 14, or 15 or 16 in long rounds). Smaller regions don't have it: a miss
 * that's poor within the USA would be forgiven in a short round. Games already made keep the version saved with them.
 */
const TIMED_REGIONS = ['world', FAMOUS]
/** The scoring version for a new game. */
export function newScoring(settings) {
  const timed = TIMED_REGIONS.includes(settings.region)
  const long = timed && countedSeconds(settings) > USUAL_SECONDS
  if (speedCounts(settings)) return long ? 16 : timed ? 14 : 13
  return long ? 15 : timed ? 8 : 7
}
export const hasBonuses = ({ movement, scoring } = {}) => movement === NO_MOVE && scoring === 2
export const hasPenalties = ({ movement, scoring } = {}) =>
  scoring === 4 || scoring === 5 || (movement === NO_MOVE && scoring === 3)
export const hasLatitudeBonus = ({ movement, region, scoring } = {}) => movement === NO_MOVE && region === 'world' && scoring === 5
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
    settings.region === FAMOUS && 'Every round is a famous landmark.',
    settings.movement === NO_MOVE && 'Look all around from one spot.',
    speedCounts(settings) &&
      `After a ${FREE_LOOK_SECONDS}-second free look, the faster you guess, the more you score.`,
    placeHint(settings),
    hasLatitudeBonus(settings) && `A pin within ${LATITUDE.range}° of the right latitude earns some or all of that back.`,
  ].filter(Boolean).join(' ')

/** The most one round can earn under a game's settings. */
export const maxRoundScore = (settings) => MAX_ROUND_SCORE + (hasBonuses(settings) ? COUNTRY_BONUS : 0)

/**
 * Exponential falloff: a perfect guess earns 5000 points, about 2000 km away
 * earns roughly a third, and anything near the antipode earns close to zero.
 * Anything within about 200 m rounds to the full 5000. From scoring 8 the
 * game's time limit can stretch or shrink those distances, and bend the curve (distanceScale, distancePower).
 */
export function scoreForDistance(km, settings) {
  if (bendsWithTime(settings) && km <= FULL_POINTS_KM) return MAX_ROUND_SCORE
  return Math.round(MAX_ROUND_SCORE * Math.exp(-((km / distanceScale(settings)) ** distancePower(settings))))
}

/**
 * Scores a round's distance, speed, and bonuses or penalties. Rounds where
 * more than distance can count return the parts for the result screens:
 * { score, distanceScore, seconds, multiplier } plus any of continentBonus,
 * countryBonus, continentPenalty, countryPenalty and latitudeBonus that
 * applied; seconds and multiplier are left out if speed doesn't count.
 * Nothing is taken off unless the place is known to be wrong, so a failed
 * lookup costs no points. latitudeBonus comes with latitudeOff, in degrees to
 * one decimal.
 */
export function scoreGuess(km, settings = {}, seconds = 0, { rightContinent, rightCountry, latitudeOff } = {}) {
  const distanceScore = scoreForDistance(km, settings)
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
    speed.multiplier = speedMultiplier(speed.seconds, settings.timeLimit, settings.scoring)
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
  const extra = hasLatitudeBonus(settings) ? Math.min(off, latitudePoints(off10)) : 0
  const latitude = extra ? { latitudeBonus: extra, latitudeOff: off10 } : {}
  return { score: points + extra, distanceScore, ...bonuses, ...penalties, ...speed, ...latitude }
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

/** Distances are worked out, scored and saved in kilometres, and shown in the player's units (settings.js). */
export const KM_PER_MILE = 1.609344
const FEET_PER_MILE = 5280

/** One decimal below 100, whole after that. */
const rounded = (n) => (n < 99.95 ? n.toFixed(1) : Math.round(n).toLocaleString())

/** A distance as players see it: feet up to 1,000 then miles, or meters up to 1 km then kilometers. */
export function formatDistance(km) {
  if (units.value === 'km') {
    const meters = Math.round(km * 1000)
    return meters < 1000 ? `${meters} m` : `${rounded(km)} km`
  }
  const miles = km / KM_PER_MILE
  const feet = Math.round(miles * FEET_PER_MILE)
  return feet <= 1000 ? `${feet.toLocaleString()} ft` : `${rounded(miles)} mi`
}

/** How close a pin has to be for its distance points to round to all 5,000, in words. It goes by the round's time limit, like the points. */
export function spotOnDistance(settings) {
  const rounds = (-Math.log(1 - 0.5 / MAX_ROUND_SCORE)) ** (1 / distancePower(settings)) * distanceScale(settings)
  const meters = (bendsWithTime(settings) ? Math.max(FULL_POINTS_KM, rounds) : rounds) * 1000
  const far = units.value === 'km' ? meters : (meters / 1000 / KM_PER_MILE) * FEET_PER_MILE
  const step = far < 100 ? 1 : far < 1000 ? 10 : 100
  return `${(Math.floor(far / step + 1e-9) * step).toLocaleString()} ${units.value === 'km' ? 'meters' : 'feet'}`
}
