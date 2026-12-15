import { watch } from 'vue'

/** The "Movement" setting: walk around Street View, or stay on one spot. */
export const MOVE = 'move'
export const NO_MOVE = 'none'

export const MOVEMENTS = {
  [MOVE]: 'Move around',
  [NO_MOVE]: 'No move',
}

export const NO_MOVE_HINT =
  'Look all around from one spot. After a 10-second free look, the faster you guess, the more you score.'

/** What earns a bonus in a region. */
export const bonusHint = (region) =>
  ({ world: 'The right country or continent earns a bonus.', usa: 'The right state earns a bonus.' })[region] ??
  'The right country earns a bonus.'

/** No move rounds always have a time limit, because speed counts (seconds). */
export const NO_MOVE_TIME_LIMIT = 120

export const TIME_LIMITS = [
  { seconds: 0, label: 'No limit' },
  { seconds: 60, label: '1 minute' },
  { seconds: 120, label: '2 minutes' },
  { seconds: 180, label: '3 minutes' },
]

/** No move rounds open with this many seconds that cost nothing, before the clock starts. */
export const FREE_LOOK_SECONDS = 10

/**
 * The share of its points a No move guess keeps: all of it during the free
 * look, then falling evenly to half at the time limit.
 */
export const speedShare = (seconds, limit) =>
  1 - 0.5 * Math.min(1, Math.max(0, (seconds - FREE_LOOK_SECONDS) / limit))

/** The share used for scores: rounded to two decimals, so the sum shown to players adds up. */
export const speedMultiplier = (seconds, limit) => Math.round(speedShare(seconds, limit) * 100) / 100

/**
 * What the round's clock shows after `elapsed` seconds: the free look counting
 * down first in No move rounds, then the time limit. Null without a limit.
 */
export function roundClock({ movement, timeLimit }, elapsed) {
  if (!timeLimit) return null
  const free = movement === NO_MOVE ? FREE_LOOK_SECONDS : 0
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
 * Keeps a settings form's time limit valid: choosing No move sets 2 minutes,
 * and going back restores what was chosen before.
 */
export function keepTimeLimitValid(form) {
  let before = form.timeLimit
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

export const timeLimitsFor = (movement) =>
  movement === NO_MOVE ? TIME_LIMITS.filter((t) => t.seconds) : TIME_LIMITS
