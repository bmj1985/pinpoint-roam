import { CODE_CHARS } from './codes'

/**
 * One challenge a day, the same for everyone, with no server: the first
 * person to open it each day finds its places and saves them under the day's
 * code. The database keeps only the first save (see database.rules.json),
 * so everyone else plays the same places.
 */
export const DAILY_ZONE = 'America/Chicago'
export const DAILY_SETTINGS = Object.freeze({ region: 'world', movement: 'move', rounds: 5, timeLimit: 300, speed: false })
/** Daily codes start with this; other codes never do. */
export const DAILY_MARK = '9'
/** The first day with a daily. */
export const FIRST_DAILY = '2026-12-20'
const FIRST_DAY = Date.UTC(2026, 0, 1)
const DAY = 86_400_000

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: DAILY_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

/** A moment as its day in Chicago, "2026-12-21". */
export const dayIn = (time = Date.now()) => dayFormat.format(time)

const utcOf = (day) => Date.parse(`${day}T00:00:00Z`)
const dayOfUtc = (time) => new Date(time).toISOString().slice(0, 10)
export const previousDay = (day) => dayOfUtc(utcOf(day) - DAY)
export const nextDay = (day) => dayOfUtc(utcOf(day) + DAY)

/** When a day starts: midnight in Chicago. */
export function dayStarts(day) {
  // Chicago is 5 or 6 hours behind UTC: the first quarter hour that's that day there.
  for (let t = utcOf(day) + 4 * 3_600_000; ; t += 900_000) if (dayIn(t) === day) return t
}

/** When the daily for a moment's day closes: the next midnight in Chicago. */
export const dailyCloses = (time = Date.now()) => dayStarts(nextDay(dayIn(time)))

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

export const isDailyCode = (code) => String(code ?? '').startsWith(DAILY_MARK)

const nameFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
/** "Daily · Mon, Dec 21". */
export const dailyName = (day) => `Daily · ${nameFormat.format(utcOf(day))}`
