import { DAILY_SETTINGS, dailyName, nextDay, previousDay } from './daily'
import { formatDistance } from './geo'
import { hasFinished } from './roundRankings'
import { roundMark } from './shareResult'

/** "Your daily", the single player one: how you're doing against yourself, and nobody else. */

const asList = (rounds) => (Array.isArray(rounds) ? rounds : Object.values(rounds ?? {}))
const number = (n) => Math.round(n).toLocaleString('en-US')
const averageOf = (games) => (games.length ? games.reduce((sum, g) => sum + g.total, 0) / games.length : 0)
const bestOf = (games) => Math.max(0, ...games.map((g) => g.total))
const closestOf = (games) =>
  Math.min(...games.flatMap((g) => g.rounds.filter((r) => !r.timedOut && r.distanceKm != null).map((r) => r.distanceKm)))

/** Your numbers on `today`, from your saved results by code. Only finished games count. `before` leaves today's out. */
export function soloStats(results, today) {
  const games = Object.values(results ?? {})
    .filter((r) => r.day <= today && hasFinished(r, DAILY_SETTINGS.rounds))
    .map((r) => ({ day: r.day, total: r.total ?? 0, rounds: asList(r.rounds) }))
    .sort((a, b) => (a.day < b.day ? -1 : 1))
  let run = 0
  let bestStreak = 0
  games.forEach((g, i) => {
    run = i && games[i - 1].day === previousDay(g.day) ? run + 1 : 1
    bestStreak = Math.max(bestStreak, run)
  })
  const last = games.at(-1)
  const earlier = games.filter((g) => g.day !== today)
  const week = []
  for (let day = today; week.length < 7; day = previousDay(day)) week.unshift({ day, total: games.find((g) => g.day === day)?.total ?? null })
  return {
    games: games.length,
    average: averageOf(games),
    best: bestOf(games),
    // Still going if the last was yesterday: today isn't over.
    streak: last && (last.day === today || nextDay(last.day) === today) ? run : 0,
    bestStreak,
    today: last?.day === today ? last : null,
    before: { games: earlier.length, average: averageOf(earlier), best: bestOf(earlier), closest: closestOf(earlier) },
    week,
  }
}

/** A line on how today's went against your own past games. A lower score is only a score to beat. */
export function verdict({ today, before }) {
  if (!today) return ''
  if (!before.games) return "Your first one. Tomorrow you'll have a score to beat."
  const over = Math.round(today.total - before.average)
  const line = today.total > before.best
    ? `New personal best! ${number(today.total - before.best)} more than your last one.`
    : over > 0 ? `${number(over)} above your average.` : `${number(before.average)} is the average to beat tomorrow.`
  const closest = closestOf([today])
  return closest < before.closest ? `${line} Closest guess yet: ${formatDistance(closest)}.` : line
}

/** What "Share my result" sends: your score and a square a round, with nothing about the places. */
export const soloText = ({ day, total, rounds }, link) =>
  [`luke is n00b: my daily, ${dailyName(day).replace('Daily · ', '')}`, `${number(total)} points`, rounds.map(roundMark).join(''), `Play yours: ${link}`].join('\n')
