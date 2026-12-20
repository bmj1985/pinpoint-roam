import { speedCounts } from './movement'
import { PHONE_QUERY } from './screens'

/**
 * Anonymous daily totals for the admin page: plain counters such as "games
 * started today". Nothing about who played, or where, is ever sent. Counting
 * never gets in the way of playing: if it fails, the game carries on.
 */

/** Days follow Pacific time, because that's when Google's daily limits reset. */
const pacificDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
})

/** A moment as its Pacific day, "2026-12-15". */
export const dayOf = (time = Date.now()) => pacificDay.format(time)

const databaseURL = import.meta.env?.VITE_FIREBASE_DATABASE_URL

// Only the live site counts: not this computer, and not preview links ("site--name-id.web.app").
export const isLiveSite = () =>
  Boolean(import.meta.env?.PROD && databaseURL) && !/^(localhost|127\.|\[::1\])|--/.test(window.location.hostname)

/**
 * Adds to today's counters, e.g. count({ visits: 1 }). Uses a plain request
 * rather than the Firebase library, so single player keeps no connection open.
 */
export function count(amounts) {
  if (!isLiveSite()) return
  const body = {}
  for (const [key, by] of Object.entries(amounts)) if (by > 0) body[key] = { '.sv': { increment: by } }
  if (!Object.keys(body).length) return
  fetch(`${databaseURL.replace(/\/$/, '')}/stats/daily/${dayOf()}.json?print=silent`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    keepalive: true, // still sent if the page is closing
  }).catch(() => {})
}

/**
 * The counter for this device's time zone, e.g. "tz-America|Denver": roughly
 * where a game is played, without looking anyone up. Database keys can't
 * contain "/". A name the database rules wouldn't take counts as Unknown,
 * because one refused counter would lose the others sent with it.
 */
export function zoneKey(zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const name = String(zone ?? '').replaceAll('/', '|')
  return /^[A-Za-z0-9_+|-]{2,40}$/.test(name) ? `tz-${name}` : 'tz-Unknown'
}

/**
 * "phone", or "wide" for a desktop or tablet, by the same test the game uses
 * for its phone layout, at the moment a game starts.
 */
export const deviceOf = () => (window.matchMedia?.(PHONE_QUERY)?.matches ? 'phone' : 'wide')

/** The daily counter for this device's type, "device-phone" or "device-wide". */
export const deviceKey = () => `device-${deviceOf()}`

/**
 * How a game is played, for counter names: "none-speed" is No move where speed
 * counts. Counters from before the Scoring setting have only the movement.
 */
export const playStyle = (settings) => `${settings.movement}-${speedCounts(settings) ? 'speed' : 'accuracy'}`

/** Counts a single player game and the settings it used. */
export const countGame = (settings) => {
  const { region, timeLimit, rounds } = settings
  count({
    games: 1,
    [`region-${region}`]: 1,
    [`movement-${playStyle(settings)}`]: 1,
    [`limit-${timeLimit}`]: 1,
    [`length-${rounds}`]: 1,
    [zoneKey()]: 1,
    [deviceKey()]: 1,
  })
}

/** Counts a finished single player round and its points. */
export const countRound = (settings, score) =>
  count({ [`rounds-${playStyle(settings)}`]: 1, [`points-${playStyle(settings)}`]: score })
