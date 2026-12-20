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

/** The "Time per round" choices. A new one also needs adding to database.rules.json, twice, or its games aren't counted. */
export const TIME_LIMITS = [
  { seconds: 0, label: 'No limit' },
  { seconds: 60, label: '1 minute' },
  { seconds: 120, label: '2 minutes' },
  { seconds: 180, label: '3 minutes' },
  { seconds: 300, label: '5 minutes' },
  { seconds: 1800, label: '30 minutes' },
  { seconds: 3600, label: '60 minutes' },
]

/** The "Open for" choices for a challenge, in hours, before "Custom…" (which is 2 days or more). */
export const CHALLENGE_WINDOWS = [1, 3, 6, 12, 24]

/** The "Open for" choices long enough for one person to play every round at the full time limit. */
export const challengeWindows = (rounds, timeLimit) =>
  CHALLENGE_WINDOWS.filter((hours) => hours * 3600 >= rounds * timeLimit)

/** Rounds where speed counts open with this many seconds that cost nothing, before the clock starts. */
export const FREE_LOOK_SECONDS = 10

/** The share of the points that's gone by the time limit, when speed counts. */
export const MAX_SPEED_LOSS = 0.5

/**
 * The share of its points a guess keeps when speed counts: all of it during the free
 * look, then falling evenly to half at the time limit.
 */
export const speedShare = (seconds, limit) =>
  1 - MAX_SPEED_LOSS * Math.min(1, Math.max(0, (seconds - FREE_LOOK_SECONDS) / limit))

/** The share used for scores: rounded to two decimals, so the sum shown to players adds up. */
export const speedMultiplier = (seconds, limit) => Math.round(speedShare(seconds, limit) * 100) / 100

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

/** Seconds as "1:05". */
export const formatClock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * Gives a settings form its usual time limit: choosing No move sets 2 minutes,
 * and going back restores what was chosen before.
 */
export function useUsualTimeLimit(form) {
  let before = form.movement === NO_MOVE ? 0 : form.timeLimit
  watch(
    () => form.movement,
    (movement) => {
      if (movement === NO_MOVE) {
        before = form.timeLimit
        form.timeLimit = NO_MOVE_TIME_LIMIT
      } else form.timeLimit = before
    },
  )
}
