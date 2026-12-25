import { finalRanking } from './roundRankings'

/**
 * Whether a player who has just finished took the top score: first place on the leaderboard (a shared first counts),
 * with at least one other player on it. The first to finish has nobody to beat, so that isn't one.
 */
export function tookTopScore(standings, uid) {
  if (!uid || (standings?.length ?? 0) < 2) return false
  return finalRanking(standings).find((p) => p.id === uid)?.place === 1
}
