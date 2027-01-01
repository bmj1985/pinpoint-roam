import { creatorLine } from './creator'
import { boardCloses, dailyCode, dayIn, dayOfCode, FIRST_DAILY, isDailyCode, nameOfCode, nextDay, trackOfCode, TRACK_IDS, TRACKS } from './daily'
import { DISTANCE_SCALE_KM, distanceScale, MAX_ROUND_SCORE, maxRoundScore, scoreGuess } from './geo'
import { describeSettings } from './openChallenges'
import { removalFor } from './removeChallenge'
import { finalRanking, hasFinished } from './roundRankings'

/** Closed challenges and the standings over all of them, for the Past challenges page. */

const asList = (rounds) => (Array.isArray(rounds) ? rounds : Object.values(rounds ?? {}))
/** Everyone who finished a challenge, best first, each with a place. */
export const board = (c) =>
  finalRanking(
    Object.entries(c?.results ?? {})
      .filter(([, r]) => hasFinished(r, c.settings?.rounds))
      .map(([id, r]) => ({ ...r, id, total: r.total ?? 0, rounds: asList(r.rounds) })),
  )

/**
 * What has closed, newest day first: every daily so far on every
 * track, whose codes follow from the date, and the player's own challenges ({ code: closesAt }).
 * A daily's `day` is its own, though its board closes on the next, and a challenge's is the one it closed on here.
 * Within a day the dailies come first, in the order of the tracks.
 */
export function pastEntries(mine, now) {
  const list = Object.entries(mine ?? {})
    .filter(([, closesAt]) => closesAt <= now)
    .map(([code, closesAt]) => ({ code, closesAt, day: dayIn(closesAt), daily: false }))
  for (let day = FIRST_DAILY; boardCloses(day) <= now; day = nextDay(day)) {
    for (const track of TRACK_IDS) if (day >= TRACKS[track].first) list.push({ code: dailyCode(day, track), closesAt: boardCloses(day), day, daily: true, track })
  }
  return list.sort((a, b) => b.day.localeCompare(a.day) || b.daily - a.daily || b.closesAt - a.closesAt)
}

/** A closed challenge's line on the Past tab, or null if nobody finished it (or nobody opened that daily). */
export function pastRow(code, c, uid) {
  const players = board(c)
  if (!players.length) return null
  return {
    code,
    name: isDailyCode(code) ? nameOfCode(code) : c.name ?? '',
    creator: creatorLine(code, c, uid),
    about: describeSettings(c.settings),
    closesAt: c.closesAt,
    daily: Boolean(c.daily),
    day: isDailyCode(code) ? dayOfCode(code) : dayIn(c.closesAt),
    // Which of the day's games it was.
    ...(isDailyCode(code) && { track: trackOfCode(code) }),
    finished: players.length,
    winners: players.filter((p) => p.place === 1).map(({ id, name }) => ({ id, name })),
    myPlace: players.find((p) => p.id === uid)?.place ?? null,
    played: Boolean(c.results[uid]),
    removal: removalFor(code, c, uid),
  }
}

/** Only the challenges a player took part in. */
export const inMyGames = (challenges, uid) => challenges.filter((c) => c?.results?.[uid])

/** Finished games it takes to be ranked, the practice ones included. Brandon plans to raise this to 50. */
export const FEWEST_GAMES = 20
/** Each player's first games on a board, while they learn: left out of their average. */
export const PRACTICE_GAMES = 10
/** Each player's rating starts from this many games at the group's average, so a few good games count for less than many. */
export const STARTING_GAMES = 10

/**
 * A game's points as if its rounds had the usual time limit, so games of any
 * length compare. Only where that sets the points (scalesWithTime) does it change anything.
 */
const WITHOUT_TIME = { 8: 7, 10: 9, 12: 11, 14: 13, 15: 7, 16: 13 } // the same rules, but for the time limit
function comparablePoints({ total, rounds }, settings) {
  if (distanceScale(settings) === DISTANCE_SCALE_KM) return total
  const usual = { ...settings, scoring: WITHOUT_TIME[settings.scoring] }
  return rounds.reduce((sum, r) => sum + (r.score && r.distanceKm != null ? scoreGuess(r.distanceKm, usual, r.seconds).score : r.score ?? 0), 0)
}

/**
 * The all-time standings over some closed challenges: { ranked, waiting }.
 * A game's average per round is its share of the most it could earn, out of
 * 5,000, so older rules, shorter games and other time limits compare fairly. A player's first
 * PRACTICE_GAMES don't count toward it. The rating is their average with STARTING_GAMES games at the group's average added in.
 * `waiting` has the players with too few games to be ranked, whose average is
 * null until a game counts.
 */
export function allTime(challenges) {
  const players = new Map()
  let points = 0
  let counted = 0 // games past each player's practice
  for (const c of [...challenges].filter(Boolean).sort((a, b) => a.closesAt - b.closesAt)) {
    const finished = board(c)
    for (const { id, name, photoURL, place, ...played } of finished) {
      const average = (comparablePoints(played, c.settings) / (c.settings.rounds * maxRoundScore(c.settings))) * MAX_ROUND_SCORE
      const p = players.get(id) ?? { id, points: 0, games: 0, wins: 0 }
      const counts = p.games >= PRACTICE_GAMES
      players.set(id, {
        ...p, name, photoURL, // as in their latest game
        points: p.points + (counts ? average : 0),
        games: p.games + 1,
        wins: p.wins + (place === 1 && finished.length > 1 ? 1 : 0),
      })
      if (counts) {
        points += average
        counted++
      }
    }
  }
  const all = [...players.values()].map(({ points: own, ...p }) => {
    const n = p.games - PRACTICE_GAMES
    if (n <= 0) return { ...p, average: null, rating: null }
    return { ...p, average: own / n, rating: (own + STARTING_GAMES * (points / counted)) / (n + STARTING_GAMES) }
  })
  const ranked = all.filter((p) => p.games >= FEWEST_GAMES).sort((a, b) => b.rating - a.rating || b.average - a.average)
  let place = 0
  return {
    ranked: ranked.map((p, i) => {
      if (!i || p.rating !== ranked[i - 1].rating) place = i + 1
      return { ...p, place }
    }),
    waiting: all.filter((p) => p.games < FEWEST_GAMES).sort((a, b) => b.games - a.games || b.average - a.average),
  }
}
