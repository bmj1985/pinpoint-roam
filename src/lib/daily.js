import { CODE_CHARS } from './codes'

/**
 * One challenge a day, the same for everyone, with no server: the first
 * person to open it each day finds its places and saves them under the day's
 * code. The database keeps only the first save (see database.rules.json),
 * so everyone else plays the same places.
 *
 * A day is a date, and each player's starts and ends at their own midnight.
 * Everyone on the same date shares its places and leaderboard, which closes
 * once that date is over everywhere.
 */
/** What a new day's daily is saved with. One already saved keeps its own: rounds were 5 minutes until December 2026. */
export const DAILY_SETTINGS = Object.freeze({ region: 'world', movement: 'move', rounds: 5, timeLimit: 180, speed: false })
/** Daily codes start with this; other codes never do. */
export const DAILY_MARK = '9'
/** The first day with a daily. */
export const FIRST_DAILY = '2026-12-20'
const FIRST_DAY = Date.UTC(2026, 0, 1)
const HOUR = 3_600_000
const DAY = 24 * HOUR

const utcOf = (day) => Date.parse(`${day}T00:00:00Z`)
const dayOfUtc = (time) => new Date(time).toISOString().slice(0, 10)

/** A moment as its day where this device is, "2026-12-21". */
export function dayIn(time = Date.now()) {
  const d = new Date(time)
  return dayOfUtc(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
}
/** When this device's day ends: its next midnight. */
export function nextMidnight(time = Date.now()) {
  const d = new Date(time)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()
}

// Time zones run from 12 hours behind UTC to 14 ahead.
/** The day it is where days start last, and first. */
export const earliestDay = (time = Date.now()) => dayOfUtc(time - 12 * HOUR)
export const latestDay = (time = Date.now()) => dayOfUtc(time + 14 * HOUR)
/** When a day's leaderboard closes: once the day has ended everywhere. */
export const boardCloses = (day) => utcOf(day) + DAY + 12 * HOUR
export const previousDay = (day) => dayOfUtc(utcOf(day) - DAY)
export const nextDay = (day) => dayOfUtc(utcOf(day) + DAY)

const chicagoHour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' })
/**
 * The time saved with a day's places (`opensAt`): midnight in Chicago, where
 * every day used to start. The database's rules count from it, to 20 hours
 * before for the places where the day starts first (see database.rules.json).
 */
export function dayStarts(day) {
  const summer = utcOf(day) + 5 * HOUR
  return Number(chicagoHour.format(summer)) === 0 ? summer : summer + HOUR
}

/** The day's code: the mark, then the number of days since 2026 in four code characters. */
export function dailyCode(day) {
  let n = Math.round((utcOf(day) - FIRST_DAY) / DAY)
  let code = ''
  for (let i = 0; i < 4; i++) {
    code = CODE_CHARS[n % CODE_CHARS.length] + code
    n = Math.floor(n / CODE_CHARS.length)
  }
  return DAILY_MARK + code
}

/** The day a daily's code stands for: goes by the code, whatever was saved under it. */
export function dayOfCode(code) {
  const n = [...String(code).slice(1)].reduce((sum, c) => sum * CODE_CHARS.length + CODE_CHARS.indexOf(c), 0)
  return dayOfUtc(FIRST_DAY + n * DAY)
}

export const isDailyCode = (code) => String(code ?? '').startsWith(DAILY_MARK)

const nameFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
/** "Daily · Mon, Dec 21". */
export const dailyName = (day) => `Daily · ${nameFormat.format(utcOf(day))}`
