import { previousDay } from './daily'
import { spotOnDistance } from './geo'
import { STREET_VIEW_COUNTRIES } from './streetViewCountries'
import { NO_MOVE_EXTRAS } from './noMoveCountries'

/**
 * Streaks and badges, saved under each player's account (players/UID). They
 * count only challenges played from the day they went live.
 */
export const BADGES = [
  { id: 'first-win', icon: '🥇', name: 'First win', about: 'Come first in a challenge with someone else in it' },
  { id: 'five-wins', icon: '🏆', name: 'Five wins', about: 'Win 5 challenges' },
  { id: 'spot-on', icon: '🎯', name: 'Spot on', get about() { return `Guess within ${spotOnDistance()}` } },
  { id: 'perfect', icon: '💯', name: 'Perfect game', about: 'Score 25,000 in a 5-round challenge' },
  { id: 'streak-7', icon: '🔥', name: 'Week streak', about: 'Finish the daily 7 days in a row' },
  { id: 'streak-30', icon: '🌋', name: 'Month streak', about: 'Finish the daily 30 days in a row' },
]
/** Every country the game can drop you in, Move around or No move. */
export const PICKABLE_COUNTRIES = new Set([...STREET_VIEW_COUNTRIES, ...Object.values(NO_MOVE_EXTRAS).flat()])

/** A country's name as a database key, which can't hold . # $ [ ] / (as in "Antigua and Barb."). */
export const countryKey = (name) => name.replace(/[.#$[\]/%]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
const PICKABLE_KEYS = new Set([...PICKABLE_COUNTRIES].map(countryKey))
const SPOT_ON_KM = 0.2 // 656 feet

/** How many of the countries the game picks a player has put a pin in when it was the answer. */
export const countriesFound = (saved) => Object.keys(saved?.countries ?? {}).filter((key) => PICKABLE_KEYS.has(key)).length

/** How many rounds a player has pinned in the right country, the same country as often as they like. */
export const rightGuesses = (saved) => Object.values(saved?.right ?? {}).reduce((sum, n) => sum + n, 0)

const levels = (id, icon, name, steps) =>
  ['Bronze', 'Silver', 'Gold', 'Platinum'].map((level, i) => ({ id: `${id}-${level.toLowerCase()}`, icon, name: `${name}: ${level}`, level, at: steps[i] }))
/** The badges with levels, each shown as one badge that moves up. */
export const TRACKS = [
  {
    id: 'right', icon: '📍', name: 'Right guesses', about: 'Put your pin in the right country, as often as you can',
    count: rightGuesses, tiers: levels('right', '📍', 'Right guesses', [50, 200, 500, 1000]),
  },
  {
    id: 'countries', icon: '🗺️', name: 'Different countries', about: `Put your pin in the right country, for up to all ${PICKABLE_COUNTRIES.size} the game picks`,
    count: countriesFound, tiers: levels('countries', '🗺️', 'Different countries', [25, 50, 100, PICKABLE_COUNTRIES.size]),
  },
]
/** Every badge that can be saved, each level on its own. */
export const ALL_BADGES = [...BADGES, ...TRACKS.flatMap((t) => t.tiers)]

/** Where a player is on a track: { count, tier: the highest level earned, next: the one after it }. */
export function trackLevel({ count, tiers }, saved) {
  const reached = tiers.findLastIndex((t) => saved?.badges?.[t.id])
  return { count: count(saved), tier: tiers[reached], next: tiers[reached + 1] }
}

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
 * What a finished challenge earns: { badges, countries, right, streak }.
 * `game` is the challenge's code, the player's rounds and total, plus the country of each round the pin was in the right one for (else null) and
 * the daily's day, if it was one. `saved` is what the player has so far.
 */
export function gameBadges({ code, rounds, total, countries = [], daily }, saved) {
  const has = (id) => Boolean(saved.badges?.[id])
  const badges = []
  if (rounds.some((r) => !r.timedOut && r.distanceKm != null && r.distanceKm <= SPOT_ON_KM)) badges.push('spot-on')
  if (rounds.length === 5 && total >= 25000) badges.push('perfect')
  const seen = new Set(Object.keys(saved.countries ?? {}).filter((key) => PICKABLE_KEYS.has(key)))
  const added = [...new Set(countries.filter(Boolean).map(countryKey))].filter((key) => PICKABLE_KEYS.has(key) && !seen.has(key))
  const right = countries.filter(Boolean).length
  // Saved by challenge, so a board opened again counts once.
  const after = {
    right: { ...saved.right, [code]: right },
    countries: { ...saved.countries, ...Object.fromEntries(added.map((key) => [key, true])) },
  }
  for (const { count, tiers } of TRACKS) badges.push(...tiers.filter((t) => count(after) >= t.at).map((t) => t.id))
  const streak = daily ? nextStreak(saved.streak, daily) : null
  if (streak?.count >= 7) badges.push('streak-7')
  if (streak?.count >= 30) badges.push('streak-30')
  return { badges: badges.filter((id) => !has(id)), countries: added, right, streak }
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
