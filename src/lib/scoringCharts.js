import { countedSeconds, KM_PER_MILE, MAX_ROUND_SCORE, scalesWithTime, scoreForDistance } from './geo'
import { formatClock, FREE_LOOK_SECONDS, shortLimit, speedLoss, speedMultiplier } from './movement'

/**
 * What the charts in "How scoring works" show, as ScoringChart's props: `lines` of [x, points], with the game's `own`
 * one to pick out, the `x` axis, `mark` for the point being tried, and `about` for people who can't see the chart.
 * A `unit` is what the player's distances are in, and how far the chart goes; the scoring code takes kilometres.
 */
export const UNITS = {
  km: { name: 'km', km: 1, far: 5000, example: 1000, degree: 111 },
  miles: { name: 'miles', km: KM_PER_MILE, far: 3000, example: 500, degree: 69 },
}
/** The time limits a game's own is compared with. */
const COMPARED = [60, 300, 1800]
const steps = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count)
const limitName = (seconds) => (seconds ? shortLimit(seconds) : 'No limit')
const number = (n) => n.toLocaleString()

/** Points by distance. If the time limit counts, there's a line for others too. */
export function distanceChart(settings, unit, miss) {
  const points = (away, timeLimit) => scoreForDistance(away * unit.km, { ...settings, timeLimit })
  const others = scalesWithTime(settings) ? COMPARED.filter((s) => s !== countedSeconds(settings)) : []
  const limits = [...others, settings.timeLimit].sort((a, b) => countedSeconds({ timeLimit: a }) - countedSeconds({ timeLimit: b }))
  // More of them close in, where long rounds' points fall fastest.
  const distances = steps(0, 1, 60).map((share) => Math.round(unit.far * share ** 2))
  const lines = limits.map((timeLimit) => ({
    name: limitName(timeLimit), own: timeLimit === settings.timeLimit, data: distances.map((away) => [away, points(away, timeLimit)]),
  }))
  const at = limits.map((timeLimit) => `${others.length ? `${limitName(timeLimit)}: ` : ''}${number(points(miss, timeLimit))} points`)
  return {
    lines,
    x: { max: unit.far, interval: 1000, label: (away) => (away ? number(away) : `0 ${unit.name}`), title: (away) => `${number(away)} ${unit.name} away` },
    mark: [miss, points(miss, settings.timeLimit)],
    about: `Chart of points by distance, falling from ${number(MAX_ROUND_SCORE)} on the spot. ${number(miss)} ${unit.name} away, ${at.join(', ')}.`,
  }
}

/** Points by when you guess, `miss` away, next to the most a perfect pin could still earn. */
export function speedChart(settings, unit, miss, seconds) {
  const { timeLimit, scoring } = settings
  const end = FREE_LOOK_SECONDS + timeLimit
  const points = (away, at) => Math.round(scoreForDistance(away * unit.km, settings) * speedMultiplier(at, timeLimit, scoring))
  // Speed is rounded to two decimals, so a step for each hundredth it drops makes a smooth line.
  const times = [...new Set([0, ...steps(FREE_LOOK_SECONDS, end, speedLoss(scoring) * 100).map(Math.round)])]
  const line = (name, away, own) => ({ name, own, data: times.map((at) => [at, points(away, at)]) })
  return {
    lines: [...(miss ? [line('Spot on', 0, false)] : []), line(miss ? `${number(miss)} ${unit.name === 'miles' ? 'mi' : unit.name}` : 'Spot on', miss, true)],
    x: { max: end, interval: timeLimit / 2, label: formatClock, title: (at) => `Guessed at ${formatClock(at)}` },
    mark: [seconds, points(miss, seconds)],
    about: `Chart of points by when you guess, ${number(miss)} ${unit.name} away: ${number(points(miss, 0))} points in the first ${FREE_LOOK_SECONDS} seconds, ${number(points(miss, seconds))} at ${formatClock(seconds)} and ${number(points(miss, end))} when time runs out.`,
  }
}
