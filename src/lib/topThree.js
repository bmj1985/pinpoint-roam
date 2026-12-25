import { finalRanking, hasFinished } from './roundRankings'

/** Firebase returns lists as arrays or as objects keyed by index; this always gives an array. */
const asList = (v) => (Array.isArray(v) ? v : Object.values(v ?? {}))

/**
 * The three best finished results on a challenge's board, best first, as the leaderboard ranks them: by total, then
 * by the shorter distance over all rounds. Each is { id, name, photoURL, total, place }, and the very same result
 * shares a place (1, 1, 3). `rounds` is how many the game has if the board doesn't say.
 */
export function topThree(board, rounds) {
  const count = board?.settings?.rounds ?? rounds
  const finished = Object.entries(board?.results ?? {})
    .filter(([, r]) => hasFinished(r, count))
    .map(([id, r]) => ({ id, name: r.name ?? '', photoURL: r.photoURL ?? '', total: r.total ?? 0, rounds: asList(r.rounds) }))
  return finalRanking(finished).slice(0, 3).map(({ rounds: _, ...p }) => p)
}
