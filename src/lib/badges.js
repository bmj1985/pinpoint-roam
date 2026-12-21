import { previousDay } from './daily'

/**
 * Streaks and badges, saved under each player's account (players/UID). They
 * count only challenges played from the day they went live.
 */
export const BADGES = [
  { id: 'first-win', icon: '🥇', name: 'First win', about: 'Come first in a challenge with someone else in it' },
  { id: 'five-wins', icon: '🏆', name: 'Five wins', about: 'Win 5 challenges' },
  { id: 'spot-on', icon: '🎯', name: 'Spot on', about: 'Guess within 200 m' },
  { id: 'perfect', icon: '💯', name: 'Perfect game', about: 'Score 25,000 in a 5-round challenge' },
  { id: 'streak-7', icon: '🔥', name: 'Week streak', about: 'Finish the daily 7 days in a row' },
  { id: 'streak-30', icon: '🌋', name: 'Month streak', about: 'Finish the daily 30 days in a row' },
  { id: 'every-continent', icon: '🌍', name: 'Every continent', about: 'Play a round on all six continents' },
]
export const CONTINENTS = ['africa', 'asia', 'europe', 'northAmerica', 'oceania', 'southAmerica']
const SPOT_ON_KM = 0.2

/** The streak after finishing the daily for `day`: one more if the last was the day before, else 1. */
export function nextStreak(streak, day) {
  if (streak?.lastDay >= day) return { count: streak.count, best: streak.best, lastDay: streak.lastDay }
  const count = streak?.lastDay === previousDay(day) ? streak.count + 1 : 1
  return { count, best: Math.max(count, streak?.best ?? 0), lastDay: day }
}

/** The streak as it stands on `day`: still alive if the last daily was today or yesterday. */
export const streakNow = (streak, day) =>
  streak && (streak.lastDay === day || streak.lastDay === previousDay(day)) ? streak.count : 0

/**
 * What a finished challenge earns: { badges, continents, streak }. `game` is
 * the player's rounds and total, plus the continents of each round's place and
 * the daily's day, if it was one. `saved` is what the player has so far.
 */
export function gameBadges({ rounds, total, continents = [], daily }, saved) {
  const has = (id) => Boolean(saved.badges?.[id])
  const badges = []
  if (rounds.some((r) => !r.timedOut && r.distanceKm != null && r.distanceKm <= SPOT_ON_KM)) badges.push('spot-on')
  if (rounds.length === 5 && total >= 25000) badges.push('perfect')
  const seen = new Set(Object.keys(saved.continents ?? {}))
  const added = [...new Set(continents.flat())].filter((c) => CONTINENTS.includes(c) && !seen.has(c))
  if (added.length && CONTINENTS.every((c) => seen.has(c) || added.includes(c))) badges.push('every-continent')
  const streak = daily ? nextStreak(saved.streak, daily) : null
  if (streak?.count >= 7) badges.push('streak-7')
  if (streak?.count >= 30) badges.push('streak-30')
  return { badges: badges.filter((id) => !has(id)), continents: added, streak }
}

/**
 * Whether a closed challenge's board is a new win for this player, and the
 * badges it earns. A win is coming first with at least one other player.
 */
export function winBadges(code, { closed, players, myPlace }, saved) {
  const win = closed && players >= 2 && myPlace === 1 && !saved.wins?.[code]
  if (!win) return { win: false, badges: [] }
  const wins = Object.keys(saved.wins ?? {}).length + 1
  const badges = ['first-win', wins >= 5 && 'five-wins'].filter((id) => id && !saved.badges?.[id])
  return { win: true, badges }
}
