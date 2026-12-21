import { formatDistance, haversineKm, LATITUDE, scoreForDistance, scoreGuess } from './geo'
import { FREE_LOOK_SECONDS, speedCounts } from './movement'
import { FAMOUS } from './famousPlaces'

/**
 * Finds challenge games worth a look on the admin page. These are hints, not
 * proof: an honest player can set one off, and nothing here can see a second
 * device. Players are never told or stopped.
 *
 * `checks` holds what the database clock and the player's browser recorded for
 * each round (see "Worth a look" in the README): startedAt, guessedAt, away
 * and awaySeconds.
 */
const FAST_SECONDS = 15
const FAST_KM = 0.2 // about 650 feet, where scores round to 5,000
const FAST_ROUNDS = 2 // one is luck
const LATE_SECONDS = 30 // a slow connection can add a few
const AWAY_SECONDS = 20
const AWAY_KM = 1.609344 // a mile
const SPEED_SLACK = 15
const SAME_KM = 0.01

const number = (n) => n.toLocaleString()
const plural = (n) => `${number(n)} ${n === 1 ? 'second' : 'seconds'}`
const hasPin = (round) => Number.isFinite(round.lat) && Number.isFinite(round.lng)

/** What's wrong with a round's score, if anything. */
function scoreProblem(round, place, settings) {
  const score = round.score ?? 0
  if (!hasPin(round)) return score > 0 ? `${number(score)} points without a pin` : ''
  if (!place) return ''
  const km = haversineKm(round, place)
  const moved = round.distanceKm != null && Math.abs(round.distanceKm - km) > SAME_KM
  let worth
  let wrong
  if (settings.scoring >= 6) {
    worth = scoreGuess(km, settings, round.seconds).score
    wrong = Math.abs(score - worth) > 1
  } else {
    // Bonuses and penalties changed while these rules were in use, so only the most it could be is certain.
    worth = scoreForDistance(km) + (round.countryBonus ?? 0) + (round.continentBonus ?? 0) + Math.min(LATITUDE.most, round.latitudeBonus ?? 0)
    wrong = score > worth + 1
  }
  if (wrong) return `the score is ${number(score)}, but the pin is worth ${number(worth)}`
  return moved ? `saved as ${formatDistance(round.distanceKm)} away, but the pin is ${formatDistance(km)} away` : ''
}

/** One player's game: `reasons` to list, and `fast` ones, which count only if there are enough of them. */
function inspect(challenge, result, checks) {
  const settings = { movement: 'move', ...challenge.settings }
  const reasons = []
  const fast = []
  const rounds = Object.entries(result.rounds ?? {}).filter(([, round]) => round)
  // The first challenges, with no scoring version, were scored in other ways.
  const scored = settings.scoring >= 2

  for (const [index, round] of rounds) {
    const name = `Round ${Number(index) + 1}`
    const place = challenge.locations?.[index]
    const check = checks?.[index] ?? {}
    const problem = scored && scoreProblem(round, place, settings)
    if (problem) reasons.push(`${name}: ${problem}.`)
    if (!hasPin(round) || !place) continue

    const km = haversineKm(round, place)
    const off = formatDistance(km)
    const took = check.startedAt && check.guessedAt ? Math.round((check.guessedAt - check.startedAt) / 1000) : null
    const seconds = took ?? round.seconds
    const limit = settings.timeLimit ? settings.timeLimit + (speedCounts(settings) ? FREE_LOOK_SECONDS : 0) : Infinity

    if (took != null && round.seconds != null && Math.min(took, limit) - round.seconds > SPEED_SLACK)
      reasons.push(`${name}: scored as ${plural(round.seconds)}, but took ${number(took)}.`)
    if (took - limit > LATE_SECONDS)
      reasons.push(`${name}: guessed ${plural(took - limit)} after the time limit. A computer going to sleep can do this too.`)
    if (check.awaySeconds >= AWAY_SECONDS && km <= AWAY_KM)
      reasons.push(`${name}: away ${plural(check.awaySeconds)}, then guessed ${off} off.`)
    if (seconds != null && seconds < FAST_SECONDS && km <= FAST_KM && settings.region !== FAMOUS)
      fast.push(`${name}: ${off} off in ${plural(seconds)}.`)
  }

  const sum = rounds.reduce((total, [, round]) => total + (round.score ?? 0), 0)
  if (scored && Math.abs((result.total ?? 0) - sum) > 1)
    reasons.push(`The total is ${number(result.total ?? 0)}, but the rounds add up to ${number(sum)}.`)
  return { reasons, fast }
}

/**
 * Players with something worth a look in games started since `since`, most
 * reasons first: { id, name, reasons: [{ code, challenge, text }] }.
 */
export function worthALook(challenges, checks, since = 0) {
  const players = new Map()
  for (const [code, challenge] of Object.entries(challenges ?? {})) {
    for (const [id, result] of Object.entries(challenge.results ?? {})) {
      const at = result.startedAt ?? challenge.createdAt ?? 0
      if (at < since) continue
      const found = inspect(challenge, result, checks?.[code]?.[id])
      const player = players.get(id) ?? { id, name: '', at: -1, reasons: [], fast: [] }
      if (at > player.at) Object.assign(player, { name: result.name ?? 'Player', at })
      for (const kind of ['reasons', 'fast'])
        player[kind].push(...found[kind].map((text) => ({ code, challenge: challenge.name ?? '', text })))
      players.set(id, player)
    }
  }
  return [...players.values()]
    .map(({ id, name, reasons, fast }) => ({ id, name, reasons: fast.length >= FAST_ROUNDS ? [...reasons, ...fast] : reasons }))
    .filter((p) => p.reasons.length)
    .sort((a, b) => b.reasons.length - a.reasons.length)
}
