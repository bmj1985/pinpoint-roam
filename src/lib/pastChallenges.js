import { creatorLine } from './creator'
import { boardCloses, dailyCode, dayIn, dayOfCode, FIRST_DAILY, isDailyCode, nameOfCode, nextDay, trackOfCode, TRACK_IDS, TRACKS } from './daily'
import { DISTANCE_SCALE_KM, distanceScale, MAX_ROUND_SCORE, maxRoundScore, scoreGuess } from './geo'
import { describeSettings } from './openChallenges'
import { removalFor } from './removeChallenge'
import { finalRanking, hasFinished, ordinal, roundsPlayed } from './roundRankings'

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

/** Games it takes to be ranked, the practice ones included. Brandon plans to raise this to 50. */
export const FEWEST_GAMES = 20
/** Each player's first games on a board, while they learn: left out of their average once they have played more. */
export const PRACTICE_GAMES = 10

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
 * Everyone who played at least one round of a daily but not all of them. Quitting a bad daily doesn't protect an
 * average: it counts all-time, and its unplayed rounds score nothing. Other challenges count only once finished.
 */
const quitters = (c) => (c.daily
  ? Object.entries(c.results ?? {})
    .filter(([, r]) => roundsPlayed(r?.rounds) > 0 && !hasFinished(r, c.settings?.rounds))
    .map(([id, r]) => ({ ...r, id, total: r.total ?? 0, rounds: asList(r.rounds).filter(Boolean) }))
  : [])

/**
 * The all-time standings over some closed challenges: { ranked, waiting }, each by average.
 * A game's average per round is its share of the most it could earn, out of
 * 5,000, so older rules, shorter games and other time limits compare fairly. A player's first
 * PRACTICE_GAMES count only until they have played more.
 * `waiting` has the players with too few games to be ranked, who all share the place after the ranked ones.
 */
export function allTime(challenges) {
  const players = new Map()
  for (const c of [...challenges].filter(Boolean).sort((a, b) => a.closesAt - b.closesAt)) {
    const finished = board(c)
    for (const { id, name, photoURL, place, ...played } of [...finished, ...quitters(c)]) {
      const average = (comparablePoints(played, c.settings) / (c.settings.rounds * maxRoundScore(c.settings))) * MAX_ROUND_SCORE
      const p = players.get(id) ?? { id, points: 0, games: 0, wins: 0 }
      players.set(id, {
        ...p, name, photoURL, // as in their latest game
        points: (p.games === PRACTICE_GAMES ? 0 : p.points) + average, // practice is over: start again
        games: p.games + 1,
        wins: p.wins + (place === 1 && finished.length > 1 ? 1 : 0),
      })
    }
  }
  const all = [...players.values()]
    .map(({ points, ...p }) => ({ ...p, average: points / (p.games > PRACTICE_GAMES ? p.games - PRACTICE_GAMES : p.games) }))
    .sort((a, b) => b.average - a.average || b.games - a.games)
  const ranked = all.filter((p) => p.games >= FEWEST_GAMES)
  let place = 0
  return {
    ranked: ranked.map((p, i) => {
      if (!i || p.average !== ranked[i - 1].average) place = i + 1
      return { ...p, place }
    }),
    waiting: all.filter((p) => p.games < FEWEST_GAMES).map((p) => ({ ...p, place: ranked.length + 1 })),
  }
}

/** How many players the all-time board lists. */
export const TOP = 10

/**
 * What the all-time board lists: the `top` players, the ranked ones first, and a
 * player's own line: `me` (undefined if they have no games), and whether it goes `below` as it isn't among them.
 */
export function topPlayers({ ranked, waiting }, uid) {
  const all = [...ranked, ...waiting]
  const at = all.findIndex((p) => p.id === uid)
  return { top: all.slice(0, TOP), me: all[at], below: at >= TOP }
}

/** Where a player stands all-time, and how many more games it takes to be ranked. */
export function rankLine({ ranked }, me) {
  if (me?.games >= FEWEST_GAMES) return `Your rank: ${ordinal(me.place)} of ${ranked.length}`
  const left = FEWEST_GAMES - (me?.games ?? 0)
  const toGo = `${left} ${left === 1 ? 'game' : 'games'} to be ranked`
  return me ? `You're tied for ${ordinal(me.place)}: ${toGo}` : `You have no games here yet: ${toGo}`
}
