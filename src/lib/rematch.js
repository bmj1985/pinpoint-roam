import { CHALLENGE_WINDOWS, MOVE } from './movement'

const HOUR = 3_600_000

/**
 * The "Start a new challenge" form filled in like an old challenge, for a
 * rematch: same name and settings, and open for as long (or the next choice
 * up). The new one gets new places when it's created.
 */
export function rematchForm({ name, settings, createdAt, closesAt }) {
  const hours = createdAt ? Math.round((closesAt - createdAt) / HOUR) : 24
  const listed = CHALLENGE_WINDOWS.find((h) => h >= hours)
  const days = Math.min(7, Math.max(2, Math.ceil(hours / 24)))
  return {
    name: name ?? '',
    region: settings.region,
    movement: settings.movement ?? MOVE,
    rounds: settings.rounds,
    noLimit: !settings.timeLimit,
    minutes: settings.timeLimit ? settings.timeLimit / 60 : 5,
    speed: Boolean(settings.speed),
    window: listed ?? 'custom',
    customDays: listed ? 2 : days,
  }
}
