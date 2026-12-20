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

/** "Time per round" is a number of whole minutes, from 1 to 180 (database.rules.json allows the same), or "No limit". */
export const MIN_MINUTES = 1
export const MAX_MINUTES = 180

/** The quick picks that fill the minutes box with one tap. */
export const QUICK_MINUTES = [1, 2, 5, 10, 30, 60]

/** The limits the scoring guide compares side by side (seconds). */
export const GUIDE_LIMITS = [60, 120, 180, 300]

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * What the minutes box keeps from what was typed: whole minutes from 1 to 180,
 * with a note when it changed them. Blank or not a number keeps `previous`.
 */
export function clampMinutes(typed, previous) {
  const text = String(typed ?? '').trim()
  const value = Number(text)
  if (!text || !Number.isFinite(value)) return { minutes: previous, note: '' }
  if (value < MIN_MINUTES) return { minutes: MIN_MINUTES, note: `Changed to ${plural(MIN_MINUTES, 'minute')}, the shortest allowed.` }
  if (value > MAX_MINUTES) return { minutes: MAX_MINUTES, note: `Changed to ${plural(MAX_MINUTES, 'minute')}, the longest allowed.` }
  if (!Number.isInteger(value)) {
    const minutes = Math.max(MIN_MINUTES, Math.round(value))
    return { minutes, note: `Changed to ${plural(minutes, 'minute')}: whole minutes only.` }
  }
  return { minutes: value, note: '' }
}

/** A settings form's time limit in seconds: 0 if "No limit" is on. */
export const formLimit = ({ noLimit, minutes }) => (noLimit ? 0 : Number(minutes) * 60)

/** Minutes as "50 min", "1 h" or "7 h 30 min". */
export function formatHours(minutes) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ')
}

/** The live total under the minutes box, e.g. "5 rounds × 10 min = up to 50 min". Empty without a limit. */
export const roundsTotal = (rounds, timeLimit) =>
  timeLimit ? `${rounds} rounds × ${timeLimit / 60} min = up to ${formatHours((rounds * timeLimit) / 60)}` : ''

/** A time limit in words, e.g. "No limit" or "90 minutes". */
export const describeLimit = (seconds) => (seconds ? plural(seconds / 60, 'minute') : 'No limit')

/** The "Open for" choices for a challenge, in hours, before "Custom…" (which is 2 days or more). */
export const CHALLENGE_WINDOWS = [1, 3, 6, 12, 24]

/** The "Open for" choices long enough for one person to play every round at the full time limit. */
export const challengeWindows = (rounds, timeLimit) =>
  CHALLENGE_WINDOWS.filter((hours) => hours * 3600 >= rounds * timeLimit)

/** Rounds where speed counts open with this many seconds that cost nothing, before the clock starts. */
export const FREE_LOOK_SECONDS = 10

/**
 * The share of the points that's gone by the time limit, when speed counts.
 * Scoring 7 made speed weigh less: the lowest share kept went from 50% to
 * SPEED_FLOOR. Older challenges keep half, so their scores stay comparable.
 */
export const SPEED_FLOOR = 0.7
export const OLD_SPEED_LOSS = 0.5
export const speedLoss = (scoring) => (scoring >= 7 ? Math.round((1 - SPEED_FLOOR) * 100) / 100 : OLD_SPEED_LOSS)

/**
 * The share of its points a guess keeps when speed counts: all of it during the free
 * look, then falling evenly to the floor (`1 − speedLoss`) at the time limit.
 */
export const speedShare = (seconds, limit, scoring) =>
  1 - speedLoss(scoring) * Math.min(1, Math.max(0, (seconds - FREE_LOOK_SECONDS) / limit))

export const speedMultiplier = (seconds, limit, scoring) => Math.round(speedShare(seconds, limit, scoring) * 100) / 100

/**
 * What the round's clock shows after `elapsed` seconds: the free look counting
 * down first if speed counts, then the time limit. Null without a limit.
 */
export function roundClock(settings, elapsed) {
  const { timeLimit } = settings
  if (!timeLimit) return null
  const free = speedCounts(settings) ? FREE_LOOK_SECONDS : 0
  const freeLook = elapsed < free
  const remaining = Math.max(0, Math.ceil((freeLook ? free : free + timeLimit) - elapsed))
  return {
    freeLook,
    remaining,
    text: formatClock(remaining),
    urgent: !freeLook && remaining <= 10,
    over: !freeLook && remaining === 0,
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
  let before = { noLimit: form.noLimit, minutes: form.minutes }
  watch(
    () => form.movement,
    (movement) => {
      if (movement === NO_MOVE) {
        before = { noLimit: form.noLimit, minutes: form.minutes }
        Object.assign(form, { noLimit: false, minutes: NO_MOVE_TIME_LIMIT / 60 })
      } else Object.assign(form, before)
    },
  )
}
