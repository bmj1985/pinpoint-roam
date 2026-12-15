import { MOVEMENTS, TIME_LIMITS } from './movement'
import { REGIONS } from './regions'
import { dayOf } from './usage'

/**
 * Turns the saved challenges and the daily counters into the numbers on the
 * admin page. Challenge results include names; none are used here.
 */

const DAY_MS = 86_400_000
/** Longer spans than this are shown by month. */
const MAX_DAILY = 92

const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : Object.values(v ?? {}))
const sum = (items, value) => items.reduce((s, x) => s + (value(x) ?? 0), 0)

/** Calendar days as text, worked out in UTC so that clock changes can't skip one. */
const addDays = (day, n) => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10)
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)

/** `span` is a number of days up to today, or 0 for everything. */
export function summarise(challengeData, dailyData, span, now = Date.now()) {
  const today = dayOf(now)
  const daily = Object.entries(dailyData ?? {})
    .map(([day, counts]) => ({ day, ...counts }))
    .filter((d) => d.day <= today)
  const challenges = Object.values(challengeData ?? {}).map((c) => ({
    ...c,
    settings: { movement: 'move', ...c.settings }, // the first challenges had no Movement setting
    day: dayOf(c.createdAt ?? now),
    open: c.closesAt > now,
    plays: Object.entries(c.results ?? {}).map(([id, r]) => ({
      id,
      day: dayOf(r.startedAt ?? c.createdAt ?? now),
      finished: Boolean(r.finishedAt),
      rounds: list(r.rounds),
      settings: { movement: 'move', ...c.settings },
    })),
  }))

  const everyDay = [...daily.map((d) => d.day), ...challenges.flatMap((c) => [c.day, ...c.plays.map((p) => p.day)])]
  const first = span ? addDays(today, 1 - span) : everyDay.reduce((a, b) => (a < b ? a : b), today)
  const inSpan = (x) => x.day >= first && x.day <= today

  const counts = daily.filter(inSpan)
  const created = challenges.filter(inSpan)
  const plays = challenges.flatMap((c) => c.plays).filter(inSpan)

  // One bar per day, or per month over a long span.
  const length = daysBetween(first, today) + 1
  const unit = length > MAX_DAILY ? 'month' : 'day'
  const bucketOf = unit === 'month' ? (day) => day.slice(0, 7) : (day) => day
  const buckets = new Map()
  for (let i = 0; i < length; i++) {
    const key = bucketOf(addDays(first, i))
    if (!buckets.has(key)) buckets.set(key, { key, single: 0, challenge: 0, maps: 0, viewers: 0 })
  }
  for (const d of counts) {
    const b = buckets.get(bucketOf(d.day))
    b.single += d.games ?? 0
    b.maps += d.maps ?? 0
    b.viewers += d.viewers ?? 0
  }
  for (const p of plays) buckets.get(bucketOf(p.day)).challenge++

  /** Games per choice of one setting, single player and challenges together. */
  const usage = (prefix, setting, choices) =>
    choices.map(([value, label]) => ({
      label,
      value:
        sum(counts, (d) => d[`${prefix}-${value}`]) +
        plays.filter((p) => String(p.settings[setting]) === String(value)).length,
    }))

  const averages = Object.entries(MOVEMENTS).map(([key, label]) => {
    const played = plays.filter((p) => p.settings.movement === key).flatMap((p) => p.rounds)
    const rounds = sum(counts, (d) => d[`rounds-${key}`]) + played.length
    const points = sum(counts, (d) => d[`points-${key}`]) + sum(played, (r) => r.score)
    return { label, rounds, average: rounds ? Math.round(points / rounds) : null }
  })

  const singleGames = sum(counts, (d) => d.games)
  const month = daily.filter((d) => d.day.startsWith(today.slice(0, 7)))
  return {
    first,
    unit,
    buckets: [...buckets.values()],
    visits: sum(counts, (d) => d.visits),
    games: singleGames + plays.length,
    singleGames,
    singleFinished: sum(counts, (d) => d.finished),
    challengeGames: plays.length,
    rounds: sum(averages, (a) => a.rounds),
    averages,
    settings: [
      { title: 'Region', rows: usage('region', 'region', Object.entries(REGIONS).map(([k, r]) => [k, r.label])) },
      { title: 'Movement', rows: usage('movement', 'movement', Object.entries(MOVEMENTS)) },
      { title: 'Time per round', rows: usage('limit', 'timeLimit', TIME_LIMITS.map((t) => [t.seconds, t.label])) },
      { title: 'Rounds', rows: usage('length', 'rounds', [3, 5, 10].map((n) => [n, `${n} rounds`])) },
    ],
    challenges: {
      created: created.length,
      openNow: challenges.filter((c) => c.open).length,
      players: new Set(plays.map((p) => p.id)).size,
      perChallenge: created.length ? sum(created, (c) => c.plays.length) / created.length : null,
      finished: plays.filter((p) => p.finished).length,
      list: [...created]
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
        .map((c) => ({
          day: c.day,
          region: REGIONS[c.settings.region]?.label ?? c.settings.region,
          movement: MOVEMENTS[c.settings.movement] ?? c.settings.movement,
          rounds: c.settings.rounds,
          players: c.plays.length,
          finished: c.plays.filter((p) => p.finished).length,
          open: c.open,
        })),
    },
    google: {
      mapsToday: sum(daily.filter((d) => d.day === today), (d) => d.maps),
      mapsMonth: sum(month, (d) => d.maps),
      viewersMonth: sum(month, (d) => d.viewers),
    },
  }
}
