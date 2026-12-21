import { dayOf } from './usage'

/**
 * Google Cloud stops the game's maps after 300 loads a day (see the README),
 * so nothing is ever billed. Past that, Google just shows a broken map, and
 * it gives the page no way to find out. So the game reads its own daily
 * counters (the ones the admin page adds up) and says so before anyone starts.
 */
export const DAILY_CAP = 300

const databaseURL = () => (import.meta.env?.VITE_FIREBASE_DATABASE_URL ?? '').replace(/\/$/, '')

/** Whether today's map or Street View loads have reached the cap. Unknown counts never stop anyone. */
export const capReached = (loads) => Math.max(loads?.maps ?? 0, loads?.viewers ?? 0) >= DAILY_CAP

/** Today's map and Street View loads, e.g. { maps: 120, viewers: 118 }, or null if they can't be read. */
export async function fetchTodayLoads() {
  const base = databaseURL()
  if (!base) return null
  const read = async (key) => {
    const answer = await fetch(`${base}/stats/daily/${dayOf()}/${key}.json`)
    if (!answer.ok) throw new Error(`stats ${answer.status}`)
    return Number(await answer.json()) || 0
  }
  try {
    const [maps, viewers] = await Promise.all([read('maps'), read('viewers')])
    return { maps, viewers }
  } catch {
    return null
  }
}

/** The next midnight in California, when Google's daily limits start again. */
export function nextReset(time = Date.now()) {
  const [y, m, d] = dayOf(time).split('-').map(Number)
  // Midnight Pacific is 07:00 UTC in summer and 08:00 in winter: take the first that's tomorrow there.
  const summer = Date.UTC(y, m - 1, d + 1, 7)
  return new Date(dayOf(summer) === dayOf(time) ? summer + 3_600_000 : summer)
}

/** That moment on the player's own clock, e.g. "1:00 AM". */
export const resetTime = (time = Date.now(), { timeZone, locale } = {}) =>
  new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone }).format(nextReset(time))

/** Whether playing would load the map or Street View: a visit loads each only once. */
export const needsLoads = ({ maps, viewers }) => !maps || !viewers
