import { dailyName, dayName, nextDay, previousDay, THE_DAILY, TRACK_IDS, trackOfCode, TRACKS } from './daily'
import { distancePower, distanceScale, formatDistance, newScoring } from './geo'
import { speedCounts, speedLoss } from './movement'
import { hasFinished } from './roundRankings'
import { roundMark } from './shareResult'

/** What results from before these were saved with them were played with. */
const BEFORE = Object.freeze({ timeLimit: 300, speed: false, scoring: 7 })

/** "Your daily", the single player one: how you're doing against yourself, and nobody else. */

const asList = (rounds) => (Array.isArray(rounds) ? rounds : Object.values(rounds ?? {}))
const number = (n) => Math.round(n).toLocaleString('en-US')
const averageOf = (games) => (games.length ? games.reduce((sum, g) => sum + g.total, 0) / games.length : 0)
const bestOf = (games) => Math.max(0, ...games.map((g) => g.total))
const closestOf = (games) =>
  Math.min(...games.flatMap((g) => g.rounds.filter((r) => !r.timedOut && r.distanceKm != null).map((r) => r.distanceKm)))

/**
 * A track's settings, or the ones a result was started with: until December 2026 players chose the time and scoring
 * themselves, and those results, all under the daily's own codes, keep theirs.
 */
export function soloSettings(track, result) {
  const { settings } = TRACKS[track]
  if (!result) return { ...settings, scoring: newScoring(settings) }
  const { timeLimit, speed, scoring } = { ...BEFORE, ...result }
  return { ...settings, timeLimit, speed, scoring }
}
const sameChoice = (a, b) => a.timeLimit === b.timeLimit && a.speed === b.speed
/** Whether two of a track's games' points can be compared: the same choices, and the same points for the same guess. */
export const sameSetup = (a, b) =>
  sameChoice(a, b) && distanceScale(a) === distanceScale(b) && distancePower(a) === distancePower(b) && (!speedCounts(a) || speedLoss(a.scoring) === speedLoss(b.scoring))
/** Settings that can differ between a track's games, e.g. "3 min per round · accuracy only". */
export const describeSetup = ({ timeLimit, speed }) =>
  `${timeLimit ? `${timeLimit / 60} min per round` : 'no time limit'} · ${speed ? 'speed counts' : 'accuracy only'}`

/** Days in a row with a finished game: up to now, and the most there have been. `days` are in order, each once. */
function streaks(days, today) {
  let run = 0
  let best = 0
  days.forEach((day, i) => {
    run = i && days[i - 1] === previousDay(day) ? run + 1 : 1
    best = Math.max(best, run)
  })
  const last = days.at(-1)
  // Still going if the last was yesterday: today isn't over.
  return { streak: last && (last === today || nextDay(last) === today) ? run : 0, bestStreak: best }
}

/**
 * One track's numbers. The streak, the week and the number of games take in all its games; the average and best only the `same`
 * ones, played with its settings: the ones today's was started with, or else the track's own. `before` is about those
 * too, leaving today's out.
 */
function trackStats(track, saved, all, today) {
  const settings = soloSettings(track, saved.find((r) => r.track === track && r.day === today))
  const games = all.filter((g) => g.track === track)
  const same = games.filter((g) => sameSetup(g.settings, settings))
  const earlier = same.filter((g) => g.day !== today)
  const week = []
  for (let day = today; week.length < 7; day = previousDay(day)) week.unshift({ day, total: games.find((g) => g.day === day)?.total ?? null })
  return {
    ...streaks(games.map((g) => g.day).sort(), today),
    settings,
    games: games.length,
    same: same.length,
    /** Some past games had these choices, but other points for the same guess. */
    rescored: games.some((g) => sameChoice(g.settings, settings) && !sameSetup(g.settings, settings)),
    average: averageOf(same),
    best: bestOf(same),
    today: games.find((g) => g.day === today) ?? null,
    before: { games: earlier.length, average: averageOf(earlier), best: bestOf(earlier), closest: closestOf(earlier) },
    week,
  }
}

/**
 * Your numbers on `today` for each of the day's games, from your saved results by code. Only finished games count.
 */
export function soloStats(results, today) {
  const saved = Object.entries(results ?? {}).map(([code, r]) => ({ ...r, track: trackOfCode(code) }))
  const games = saved
    .filter((r) => r.day <= today && hasFinished(r, TRACKS[r.track].settings.rounds))
    .map((r) => ({ track: r.track, day: r.day, total: r.total ?? 0, rounds: asList(r.rounds), settings: soloSettings(r.track, r) }))
  return Object.fromEntries(TRACK_IDS.map((id) => [id, trackStats(id, saved, games, today)]))
}

/** A line on how today's went against your own past games. A lower score is only a score to beat. */
export function verdict({ today, before, games, rescored }) {
  if (!today) return ''
  if (!before.games) return `Your first one${games > 1 ? ` with ${rescored ? 'the new scoring' : 'these settings'}` : ''}. Tomorrow you'll have a score to beat.`
  const over = Math.round(today.total - before.average)
  const line = today.total > before.best
    ? `New personal best! ${number(today.total - before.best)} more than your last one.`
    : over > 0 ? `${number(over)} above your average.` : `${number(before.average)} is the average to beat tomorrow.`
  const closest = closestOf([today])
  return closest < before.closest ? `${line} Closest guess yet: ${formatDistance(closest)}.` : line
}

/** What "Share my result" sends: which game, your score and a square a round, with nothing about the places. */
export const soloText = ({ day, track, total, rounds }, link) =>
  [`luke is n00b: my daily, ${track === THE_DAILY ? dayName(day) : dailyName(day, track)}`, `${number(total)} points`, rounds.map(roundMark).join(''), `Play yours: ${link}`].join('\n')
