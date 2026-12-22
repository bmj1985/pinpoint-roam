import { dayOf } from './usage'

/**
 * Google stops the game's maps after a number of loads a day, so nothing is
 * billed. Maps and Street View count together. A job in Google Cloud sets the
 * number each night, carrying unused loads forward (see job/README.md), and
 * saves it in the database. Past it, Google just shows a broken map and gives
 * the page no way to find out, so the game compares the limit with today's
 * loads and says so before anyone starts.
 */
export const DEFAULT_LIMIT = 300 // set by hand in Google Cloud, before the job's first run

/** How far ahead of Google's hourly count the game's own can be. Anyone can add to the game's, so on its own it can't close the game. */
export const MOST_AHEAD = 300

const databaseURL = () => (import.meta.env?.VITE_FIREBASE_DATABASE_URL ?? '').replace(/\/$/, '')

/** Whether today's loads have reached the limit. Unknown counts never stop anyone. */
export const capReached = (loads) => Boolean(loads) && loads.used >= loads.limit

/** Today's loads and their limit, e.g. { used: 226, limit: 755 }, or null if they can't be read. */
export async function fetchTodayLoads() {
  const base = databaseURL()
  if (!base) return null
  const today = dayOf()
  const read = async (path) => {
    const answer = await fetch(`${base}/stats/${path}.json`)
    if (!answer.ok) throw new Error(`stats ${answer.status}`)
    return answer.json()
  }
  try {
    const [maps, viewers, set] = await Promise.all([
      read(`daily/${today}/maps`), read(`daily/${today}/viewers`), read('limit').catch(() => null),
    ])
    // Google also counts loads the game doesn't, such as testing, but its count is up to an hour old.
    const google = set?.day === today ? set.used ?? 0 : null
    const own = (Number(maps) || 0) + (Number(viewers) || 0)
    return { used: google === null ? own : Math.max(google, Math.min(own, google + MOST_AHEAD)), limit: set?.loads ?? DEFAULT_LIMIT }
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
