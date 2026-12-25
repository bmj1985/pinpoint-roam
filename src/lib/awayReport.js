import { haversineKm } from './geo'
import { FREE_LOOK_SECONDS, MOVE, speedCounts, startDelay } from './movement'

/**
 * Every time a player left the game during a challenge or daily round, for the
 * admin page, however short it was and wherever the guess landed. cheatFlags.js
 * picks out only the ones that look odd.
 *
 * `checks` is what the game recorded for each round (see "Worth a look" in the
 * README). Rounds from before that was recorded aren't counted at all.
 *
 * Only time away while the round's clock runs counts, so rounds without a time
 * limit are left out. What's saved runs until the player is back, which may be
 * hours after time ran out. The guess is then sent at once, so whatever the
 * round took past its limit was time away with the clock stopped.
 */
const sum = (list, value) => list.reduce((total, item) => total + value(item), 0)

/** "12s", "3m 05s" or "2h 10m". Leaving for less than half a second is saved as 0. */
export function awayTime(seconds) {
  if (!seconds) return 'under 1s'
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`
  return `${Math.floor(seconds / 3600).toLocaleString()}h ${Math.floor((seconds % 3600) / 60)}m`
}

/** Seconds from when a round was opened until its clock runs out. */
const clockEnd = (settings) => startDelay(settings) / 1000 + (speedCounts(settings) ? FREE_LOOK_SECONDS : 0) + settings.timeLimit

/** A round's seconds away while its clock ran. */
function clockAway({ startedAt, guessedAt, awaySeconds = 0 }, settings) {
  const late = guessedAt ? Math.max(0, Math.round((guessedAt - startedAt) / 1000 - clockEnd(settings))) : 0
  return Math.min(settings.timeLimit, Math.max(0, awaySeconds - late))
}

function awayRound(code, challenge, settings, index, round, check) {
  const place = challenge.locations?.[index]
  const hasPin = Number.isFinite(round?.lat) && Number.isFinite(round?.lng)
  return {
    code,
    challenge: challenge.name ?? '',
    round: Number(index) + 1,
    at: check.startedAt,
    times: check.away,
    seconds: clockAway(check, settings),
    took: check.guessedAt ? Math.min(clockEnd(settings), Math.max(0, Math.round((check.guessedAt - check.startedAt) / 1000))) : null,
    km: hasPin && place ? haversineKm(round, place) : null,
    score: round?.score ?? null,
  }
}

/**
 * Rounds started since `since`: { rounds, awayRounds, seconds, unfinished, noClock, players }.
 * `unfinished` rounds have no guess yet, and time away is saved with the guess.
 * `noClock` rounds have no time limit.
 * `players` are those who left at least once, longest away first, each with
 * { id, name, played, times, seconds, rounds }, their rounds newest first.
 */
export function awayReport(challenges, checks, since = 0) {
  const players = new Map()
  let unfinished = 0
  let noClock = 0
  for (const [code, byPlayer] of Object.entries(checks ?? {})) {
    const challenge = challenges?.[code]
    if (!challenge) continue
    const settings = { movement: MOVE, ...challenge.settings }
    for (const [id, recorded] of Object.entries(byPlayer ?? {})) {
      const result = challenge.results?.[id]
      for (const [index, check] of Object.entries(recorded ?? {})) {
        if (!check || check.startedAt < since) continue
        if (!Number(settings.timeLimit)) {
          noClock++
          continue
        }
        if (check.away == null) {
          unfinished++
          continue
        }
        const player = players.get(id) ?? { id, name: 'Player', at: -1, played: 0, rounds: [] }
        if (result?.name && check.startedAt > player.at) Object.assign(player, { name: result.name, at: check.startedAt })
        player.played++
        if (check.away > 0) player.rounds.push(awayRound(code, challenge, settings, index, result?.rounds?.[index], check))
        players.set(id, player)
      }
    }
  }
  const all = [...players.values()]
  const left = all
    .filter((p) => p.rounds.length)
    .map(({ id, name, played, rounds }) => ({
      id,
      name,
      played,
      times: sum(rounds, (r) => r.times),
      seconds: sum(rounds, (r) => r.seconds),
      rounds: rounds.sort((a, b) => b.at - a.at),
    }))
    .sort((a, b) => b.seconds - a.seconds || b.times - a.times)
  return {
    rounds: sum(all, (p) => p.played),
    awayRounds: sum(left, (p) => p.rounds.length),
    seconds: sum(left, (p) => p.seconds),
    unfinished,
    noClock,
    players: left,
  }
}
