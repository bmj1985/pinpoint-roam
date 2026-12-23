import { watch } from 'vue'

/** The "Movement" setting: walk around Street View, or stay on one spot. */
export const MOVE = 'move'
export const NO_MOVE = 'none'

export const MOVEMENTS = {
  [MOVE]: 'Move around',
  [NO_MOVE]: 'No move',
}

/** The time limit No move starts out with (seconds). */
export const NO_MOVE_TIME_LIMIT = 120

/** Whether speed counts in a game, which takes a time limit. Older games had no such setting: it always counted in No move. */
export const speedCounts = ({ movement, timeLimit, speed }) =>
  Boolean(Number(timeLimit)) && (speed ?? movement === NO_MOVE)

/** The "Scoring" setting's choices, as [speed, label]. */
export const SCORING_CHOICES = [[false, 'Accuracy only'], [true, 'Speed counts']]

/**
 * "Time per round" is any number of whole seconds from 10 to 59, or of whole minutes
 * from 1 to 180 (database.rules.json allows the same), or "No limit".
 */
export const MINUTE = 60
export const TIME_UNITS = {
  seconds: { name: 'second', length: 1, min: 10, max: 60 },
  minutes: { name: 'minute', length: MINUTE, min: 1, max: 180 },
}
/** The unit the box shows a time in. */
export const unitOf = (seconds) => (seconds < MINUTE ? 'seconds' : 'minutes')

/** The quick picks that fill the time box with one tap, in seconds. */
export const QUICK_TIMES = [10, 20, 30, 60, 120, 300, 600, 1800, 3600]

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * What the time box keeps from what was typed, in seconds: a whole number of the unit,
 * with a note when it changed what was typed. Blank or not a number keeps `previous`.
 */
export function clampTime(typed, unit, previous) {
  const { name, length, min, max } = TIME_UNITS[unit]
  const text = String(typed ?? '').trim()
  const value = Number(text)
  if (!text || !Number.isFinite(value)) return { seconds: previous, note: '' }
  const kept = Math.min(max, Math.max(min, Math.round(value)))
  let why = ''
  if (value < min) why = ', the shortest allowed'
  else if (value > max) why = unit === 'seconds' ? '. Choose minutes for longer rounds' : ', the longest allowed'
  else if (kept !== value) why = `: whole ${name}s only`
  return { seconds: kept * length, note: why && `Changed to ${plural(kept, name)}${why}.` }
}

/** A settings form's time limit in seconds: 0 if "No limit" is on. */
export const formLimit = ({ noLimit, seconds }) => (noLimit ? 0 : Number(seconds))

/** A time limit in short, e.g. "10 sec" or "5 min". */
export const shortLimit = (seconds) => (seconds < MINUTE ? `${seconds} sec` : `${seconds / MINUTE} min`)

/** Minutes as "50 min", "1 h" or "7 h 30 min". */
export function formatHours(minutes) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ')
}

/** The live total under the time box, e.g. "5 rounds × 10 min = up to 50 min". Empty without a limit. */
export function roundsTotal(rounds, timeLimit) {
  if (!timeLimit) return ''
  const total = rounds * timeLimit
  const minutes = Math.floor(total / MINUTE)
  const seconds = total % MINUTE
  const words = [minutes && formatHours(minutes), seconds && `${seconds} sec`].filter(Boolean).join(' ')
  return `${rounds} rounds × ${shortLimit(timeLimit)} = up to ${words}`
}

/** A time limit in words, e.g. "No limit", "10 seconds" or "90 minutes". */
export function describeLimit(seconds) {
  if (!seconds) return 'No limit'
  return seconds < MINUTE ? plural(seconds, 'second') : plural(seconds / MINUTE, 'minute')
}

/** The "Open for" choices for a challenge, in hours, before "Custom…" (which is 2 days or more). */
export const CHALLENGE_WINDOWS = [1, 3, 6, 12, 24]

/** The "Open for" choices long enough for one person to play every round at the full time limit. */
export const challengeWindows = (rounds, timeLimit) =>
  CHALLENGE_WINDOWS.filter((hours) => hours * 3600 >= rounds * timeLimit)

/**
 * Rounds where speed counts open with this many seconds that cost nothing, before the clock starts.
 * Rounds under a minute have none: it would be as long as the round itself.
 */
export const FREE_LOOK_SECONDS = 10
export const freeLook = (timeLimit) => (timeLimit < MINUTE ? 0 : FREE_LOOK_SECONDS)

/**
 * Rounds under a minute start with a countdown this long, which hides the view while
 * Street View and the map load, so a slow connection doesn't use up the round.
 */
export const COUNTDOWN_SECONDS = 3
/** How long after it's opened a round's clock starts, in milliseconds. */
export const startDelay = ({ timeLimit }) => (timeLimit && timeLimit < MINUTE ? COUNTDOWN_SECONDS * 1000 : 0)

/**
 * The share of the points that's gone by the time limit, when speed counts. Each change got scoring
 * versions of its own, so games already made keep their scores: 30% in 7 and 8, 75% from 11, and half in the rest.
 */
export function speedLoss(scoring) {
  if (scoring >= 11) return 0.75
  return scoring === 7 || scoring === 8 ? 0.3 : 0.5
}
/** From scoring 11 most of that goes early in the round, along e^(−SPEED_CURVE × time used). Before, it went evenly. */
export const SPEED_CURVE = 3
export const speedCurves = (scoring) => scoring >= 11

/**
 * The share of its points a guess keeps when speed counts: all of it during the free
 * look, then falling to the floor (`1 − speedLoss`) at the time limit.
 */
export function speedShare(seconds, limit, scoring) {
  const used = Math.min(1, Math.max(0, (seconds - freeLook(limit)) / limit))
  const gone = speedCurves(scoring) ? (1 - Math.exp(-SPEED_CURVE * used)) / (1 - Math.exp(-SPEED_CURVE)) : used
  return 1 - speedLoss(scoring) * gone
}

export const speedMultiplier = (seconds, limit, scoring) => Math.round(speedShare(seconds, limit, scoring) * 100) / 100

/**
 * What the round's clock shows `sinceStart` seconds after its clock starts: the free look counting
 * down first if speed counts, then the time limit. Null without a limit.
 * `countdown` is the seconds left until a short round starts, or 0 once it has.
 */
export function roundClock(settings, sinceStart) {
  const { timeLimit } = settings
  if (!timeLimit) return null
  const elapsed = Math.max(0, sinceStart)
  const free = speedCounts(settings) ? freeLook(timeLimit) : 0
  const looking = elapsed < free
  const remaining = Math.max(0, Math.ceil((looking ? free : free + timeLimit) - elapsed))
  return {
    countdown: Math.max(0, Math.ceil(-sinceStart)),
    freeLook: looking,
    remaining,
    text: formatClock(remaining),
    urgent: !looking && remaining <= Math.min(10, timeLimit / 3),
    over: !looking && remaining === 0,
  }
}

/** Seconds as "1:05", or "1:30:05" from an hour up. */
export function formatClock(s) {
  const two = (n) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`
}

/**
 * Gives a settings form its usual time limit: choosing No move sets 2 minutes,
 * and going back restores what was chosen before.
 */
export function useUsualTimeLimit(form) {
  let before = { noLimit: form.noLimit, seconds: form.seconds }
  watch(
    () => form.movement,
    (movement) => {
      if (movement === NO_MOVE) {
        before = { noLimit: form.noLimit, seconds: form.seconds }
        Object.assign(form, { noLimit: false, seconds: NO_MOVE_TIME_LIMIT })
      } else Object.assign(form, before)
    },
  )
}
