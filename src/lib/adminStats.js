import { DEFAULT_LIMIT } from './dailyCap'
import { describeLimit, MOVEMENTS, SCORING_CHOICES, speedCounts } from './movement'
import { REGIONS } from './regions'
import { hasFinished } from './roundRankings'
import { dayOf, playStyle } from './usage'

/**
 * Turns the saved challenges and the daily counters into the numbers on the
 * admin page. Names come from challenge results and from the single player
 * games of people who were signed in; other single player games are anonymous.
 */

const DAY_MS = 86_400_000
/** Longer spans than this are shown by month. */
const MAX_DAILY = 92
const MAX_ZONES = 10
/** Players listed per device type. */
const MAX_DEVICE_PLAYERS = 10
const DEVICES = [['phone', 'Phone'], ['wide', 'Desktop or tablet']]

const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : Object.values(v ?? {}))
const sum = (items, value) => items.reduce((s, x) => s + (value(x) ?? 0), 0)

/** A daily counter for one way of playing, e.g. ("rounds", "none", true). */
function styleCount(counts, prefix, movement, speed) {
  const settings = { movement, timeLimit: 1 }
  // Counters from before the Scoring setting name only the movement; speedCounts knows the rule back then.
  const before = speedCounts(settings) === speed ? `${prefix}-${movement}` : null
  return sum(counts, (d) => (d[`${prefix}-${playStyle({ ...settings, speed })}`] ?? 0) + (d[before] ?? 0))
}

/** Calendar days as text, worked out in UTC so that clock changes can't skip one. */
export const addDays = (day, n) => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10)
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)

/** Games per time zone, biggest first, with the long tail added up as one row. */
function zoneRows(counts) {
  const totals = {}
  for (const d of counts)
    for (const [key, n] of Object.entries(d)) if (key.startsWith('tz-')) totals[key] = (totals[key] ?? 0) + n
  const rows = Object.entries(totals)
    .map(([key, value]) => ({ label: key.slice(3).replaceAll('|', ' / ').replaceAll('_', ' '), value }))
    .sort((a, b) => b.value - a.value)
  if (rows.length <= MAX_ZONES) return rows
  const rest = rows.slice(MAX_ZONES - 1)
  return [...rows.slice(0, MAX_ZONES - 1), { label: `${rest.length} other time zones`, value: sum(rest, (r) => r.value) }]
}

/**
 * Average score per round on each device type, overall and for the players
 * with the most rounds on it. Only challenge plays that saved their device count.
 */
function deviceScores(games) {
  // Names are left out: "Player 1" has played the most rounds, and keeps that name on both devices.
  const totals = new Map()
  for (const g of games) if (g.played) totals.set(g.id, (totals.get(g.id) ?? 0) + g.played)
  const order = [...totals].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).map(([id]) => id)
  const anonymous = new Map(order.map((id, i) => [id, `Player ${i + 1}`]))
  return DEVICES.map(([device, label]) => {
    const on = games.filter((g) => g.device === device && g.played)
    const byPlayer = new Map()
    for (const g of on) {
      const p = byPlayer.get(g.id) ?? { id: g.id, name: anonymous.get(g.id), rounds: 0, points: 0 }
      p.rounds += g.played
      p.points += g.points
      byPlayer.set(g.id, p)
    }
    const rounds = sum(on, (g) => g.played)
    return {
      label,
      players: byPlayer.size,
      rounds,
      average: rounds ? Math.round(sum(on, (g) => g.points) / rounds) : null,
      top: [...byPlayer.values()]
        .sort((a, b) => b.rounds - a.rounds || b.points / b.rounds - a.points / a.rounds)
        .slice(0, MAX_DEVICE_PLAYERS)
        .map(({ id, name, rounds, points }) => ({ id, name, rounds, average: Math.round(points / rounds) })),
    }
  })
}

/** One way of playing, for one player. */
const tally = (games) => {
  const rounds = sum(games, (g) => g.played)
  return { games: games.length, rounds, average: rounds ? Math.round(sum(games, (g) => g.points) / rounds) : null }
}

/** A challenge as the admin page lists it. */
const challengeRow = (c) => ({
  code: c.code,
  name: c.name ?? '',
  closesAt: c.closesAt,
  day: c.day,
  region: REGIONS[c.settings.region]?.label ?? c.settings.region,
  movement: MOVEMENTS[c.settings.movement] ?? c.settings.movement,
  rounds: c.settings.rounds,
  speed: speedCounts(c.settings),
  players: c.plays.length,
  finished: c.plays.filter((p) => p.finished).length,
  open: c.open,
})

/**
 * `singleData` is the signed-in players' single player games. They're also in
 * the daily counters, so only the player list and the count of players use them.
 * `soloData` is everyone's "Your daily" results, only for the count of players.
 * `span` is a number of days up to today, or 0 for everything.
 */
export function summarise(challengeData, dailyData, singleData, span, now = Date.now(), soloData = null) {
  const today = dayOf(now)
  const daily = Object.entries(dailyData ?? {})
    .map(([day, counts]) => ({ day, ...counts }))
    .filter((d) => d.day <= today)
  const challenges = Object.entries(challengeData ?? {}).map(([code, c]) => ({
    ...c,
    code,
    settings: { movement: 'move', ...c.settings }, // the first challenges had no Movement setting
    day: dayOf(c.createdAt ?? now),
    open: c.closesAt > now,
    plays: Object.entries(c.results ?? {}).map(([id, r]) => ({
      id,
      name: r.name ?? 'Player',
      at: r.startedAt ?? c.createdAt ?? now,
      day: dayOf(r.startedAt ?? c.createdAt ?? now),
      finished: hasFinished(r, c.settings?.rounds),
      rounds: list(r.rounds),
      settings: { movement: 'move', ...c.settings },
      speed: speedCounts({ movement: 'move', ...c.settings }),
      device: r.device,
    })),
  }))

  const signedIn = Object.entries(singleData ?? {}).flatMap(([id, games]) =>
    Object.values(games).map((g) => ({
      id, name: g.name, speed: speedCounts(g), at: g.startedAt, day: dayOf(g.startedAt), played: g.played, points: g.points, device: g.device,
    })),
  )

  const solo = Object.entries(soloData ?? {}).flatMap(([id, results]) =>
    Object.values(results).map((r) => ({ id, day: dayOf(r.startedAt), played: list(r.rounds).length })),
  )

  const everyDay = [...[...daily, ...signedIn, ...solo].map((d) => d.day), ...challenges.flatMap((c) => [c.day, ...c.plays.map((p) => p.day)])]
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
    if (!buckets.has(key)) buckets.set(key, { key, single: 0, challenge: 0, maps: 0, viewers: 0, phone: 0, wide: 0, players: new Set() })
  }
  for (const d of counts) {
    const b = buckets.get(bucketOf(d.day))
    b.single += d.games ?? 0
    b.maps += d.maps ?? 0
    b.viewers += d.viewers ?? 0
  }
  for (const p of plays) {
    const b = buckets.get(bucketOf(p.day))
    b.challenge++
    if (p.device === 'phone' || p.device === 'wide') b[p.device]++
  }
  // Each account once per bar, however many games it played a round of.
  for (const g of [...signedIn, ...solo, ...plays.map((p) => ({ ...p, played: p.rounds.length }))])
    if (g.played && inSpan(g)) buckets.get(bucketOf(g.day)).players.add(g.id)

  /** Games per choice of one setting, single player and challenges together. */
  const usage = (prefix, setting, choices) =>
    choices.map(([value, label]) => ({
      label,
      value:
        sum(counts, (d) => d[`${prefix}-${value}`]) +
        plays.filter((p) => String(p.settings[setting]) === String(value)).length,
    }))

  /** Every time limit any game used, shortest first: players can type their own. */
  const usedLimits = () => [...new Set([
    ...counts.flatMap((d) => Object.keys(d).filter((k) => /^limit-\d+$/.test(k)).map((k) => Number(k.slice(6)))),
    ...plays.map((p) => Number(p.settings.timeLimit) || 0),
  ])].sort((a, b) => a - b)

  /** The usual numbers of rounds and any other that a game had, fewest first. */
  const usedLengths = () => [...new Set([
    3, 5, 10,
    ...counts.flatMap((d) => Object.keys(d).filter((k) => /^length-\d+$/.test(k)).map((k) => Number(k.slice(7)))),
    ...plays.map((p) => Number(p.settings.rounds)).filter(Boolean),
  ])].sort((a, b) => a - b)

  /** Games, rounds and average score for each Movement and Scoring choice, which score differently. */
  const styles = Object.entries(MOVEMENTS).flatMap(([movement, label]) =>
    SCORING_CHOICES.map(([speed, scoring]) => {
      const games = plays.filter((p) => p.settings.movement === movement && p.speed === speed)
      const played = games.flatMap((p) => p.rounds)
      const rounds = styleCount(counts, 'rounds', movement, speed) + played.length
      const points = styleCount(counts, 'points', movement, speed) + sum(played, (r) => r.score)
      return {
        label, scoring, rounds,
        games: styleCount(counts, 'movement', movement, speed) + games.length,
        average: rounds ? Math.round(points / rounds) : null,
      }
    }),
  )
  const gamesBy = (key, labels) =>
    labels.map((label) => ({ label, value: sum(styles.filter((s) => s[key] === label), (s) => s.games) }))

  // One entry per account, under the name from its latest game, most recent first.
  const single = signedIn.filter(inSpan)
  const challenge = plays.map((p) => ({ ...p, played: p.rounds.length, points: sum(p.rounds, (r) => r.score) }))
  const latest = new Map()
  for (const g of [...single, ...challenge]) if (!(latest.get(g.id)?.at >= g.at)) latest.set(g.id, g)
  const players = [...latest.values()]
    .sort((a, b) => b.at - a.at)
    .map(({ id, name, day }) => ({
      id,
      name,
      day,
      // Averages with and without speed can't be compared, so they're kept apart.
      rows: [['Single', single], ['Challenge', challenge]].flatMap(([mode, games]) =>
        SCORING_CHOICES.map(([speed]) => ({
          label: `${mode}, ${speed ? 'speed' : 'accuracy'}`,
          ...tally(games.filter((g) => g.id === id && g.speed === speed)),
        })),
      ).filter((r) => r.games),
    }))

  const singleGames = sum(counts, (d) => d.games)
  const month = daily.filter((d) => d.day.startsWith(today.slice(0, 7)))
  return {
    first,
    unit,
    buckets: [...buckets.values()].map((b) => ({ ...b, players: b.players.size })),
    visits: sum(counts, (d) => d.visits),
    games: singleGames + plays.length,
    singleGames,
    singleFinished: sum(counts, (d) => d.finished),
    challengeGames: plays.length,
    rounds: sum(styles, (s) => s.rounds),
    styles,
    settings: [
      { title: 'Region', rows: usage('region', 'region', Object.entries(REGIONS).map(([k, r]) => [k, r.label])) },
      { title: 'Movement', rows: gamesBy('label', Object.values(MOVEMENTS)) },
      { title: 'Scoring', rows: gamesBy('scoring', SCORING_CHOICES.map(([, label]) => label)) },
      { title: 'Time per round', rows: usage('limit', 'timeLimit', usedLimits().map((s) => [s, describeLimit(s)])) },
      { title: 'Rounds', rows: usage('length', 'rounds', usedLengths().map((n) => [n, `${n} ${n === 1 ? 'round' : 'rounds'}`])) },
    ],
    challenges: {
      created: created.length,
      players: new Set(plays.map((p) => p.id)).size,
      perChallenge: created.length ? sum(created, (c) => c.plays.length) / created.length : null,
      finished: plays.filter((p) => p.finished).length,
      // Every open one, whatever the span, soonest to close first.
      open: challenges.filter((c) => c.open).sort((a, b) => a.closesAt - b.closesAt).map(challengeRow),
      list: [...created].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)).map(challengeRow),
    },
    players,
    zones: zoneRows(counts),
    devices: {
      // Challenge plays only, from when the device type was first saved.
      rows: DEVICES.map(([device, label]) => ({ label, value: plays.filter((p) => p.device === device).length })),
      counted: plays.filter((p) => DEVICES.some(([device]) => p.device === device)).length,
      scores: deviceScores(challenge),
    },
    google: {
      // Maps and Street View count together towards Google's daily limit.
      loadsToday: sum(daily.filter((d) => d.day === today), (d) => (d.maps ?? 0) + (d.viewers ?? 0)),
      loadsMonth: sum(month, (d) => (d.maps ?? 0) + (d.viewers ?? 0)),
    },
  }
}

/**
 * Today's and this month's loads. The total is Google's own count, saved every
 * hour by the job in Google Cloud. What the live site didn't count itself is
 * development: the game run on this computer and its tests. `dev` is null
 * while there's no count from Google to compare with.
 */
export function googleLoads(own, saved, now = Date.now()) {
  const day = dayOf(now)
  const split = (live, counted) => ({
    total: Math.max(live, counted ?? 0),
    live,
    dev: counted == null ? null : Math.max(0, counted - live),
  })
  return {
    limit: saved?.loads ?? DEFAULT_LIMIT,
    today: split(own.loadsToday, saved?.day === day ? saved.used : null),
    month: split(own.loadsMonth, saved?.day?.slice(0, 7) === day.slice(0, 7) ? saved.month : null),
  }
}

const pacificClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** How much of a month's limit would be used by now if every day used the same. */
export function evenPace(limit, now = Date.now()) {
  const [y, m, d] = dayOf(now).split('-').map(Number)
  const [hours, minutes] = pacificClock.format(now).split(':').map(Number)
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Math.round((limit * (d - 1 + (hours + minutes / 60) / 24)) / days)
}
