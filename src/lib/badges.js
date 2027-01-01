import { daysBetween, previousDay, THE_DAILY } from './daily'
import { KM_PER_MILE, MAX_ROUND_SCORE } from './geo'
import { units } from './settings'
import { STREET_VIEW_COUNTRIES } from './streetViewCountries'
import { NO_MOVE_EXTRAS } from './noMoveCountries'

/**
 * Streaks and badges, saved under each player's account (players/UID). They
 * count only challenges played from the day they went live.
 */
export const BADGES = [
  { id: 'first-win', icon: '🥇', name: 'First win', about: 'Come first in a challenge with someone else in it' },
  { id: 'spot-on', icon: '🎯', name: 'Spot on', about: `Score ${MAX_ROUND_SCORE.toLocaleString('en-US')} in a round` },
  { id: 'perfect', icon: '💯', name: 'Perfect game', about: 'Score 25,000 in a 5-round challenge' },
  { id: 'streak-7', icon: '🔥', name: 'Week streak', about: 'Finish The Daily 7 days in a row' },
  { id: 'streak-30', icon: '🌋', name: 'Month streak', about: 'Finish The Daily 30 days in a row' },
]
/** Every country the game can drop you in, Move around or No move. */
export const PICKABLE_COUNTRIES = new Set([...STREET_VIEW_COUNTRIES, ...Object.values(NO_MOVE_EXTRAS).flat()])

/** A country's name as a database key, which can't hold . # $ [ ] / (as in "Antigua and Barb."). */
export const countryKey = (name) => name.replace(/[.#$[\]/%]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
const PICKABLE_KEYS = new Set([...PICKABLE_COUNTRIES].map(countryKey))

/** How many of the countries the game picks a player has put a pin in when it was the answer. */
export const countriesFound = (saved) => Object.keys(saved?.countries ?? {}).filter((key) => PICKABLE_KEYS.has(key)).length

/** How many rounds a player has pinned in the right country, the same country as often as they like. */
export const rightGuesses = (saved) => Object.values(saved?.right ?? {}).reduce((sum, n) => sum + n, 0)

const levels = (track, steps) => ({
  ...track,
  tiers: ['Bronze', 'Silver', 'Gold', 'Platinum'].map((level, i) => ({
    id: `${track.id}-${level.toLowerCase()}`, icon: track.icon, level, at: steps[i], get name() { return `${track.name}: ${level}` },
  })),
})

const inUnits = (miles) => (units.value !== 'km' ? miles : miles === 1 ? '1.6' : Math.round(miles * KM_PER_MILE))
/** Guesses more than `from` and up to `to` miles away, in any country. Each guess is in one band. */
const closeTrack = ([from, to]) => {
  const range = `mi${to}`
  const track = {
    id: `close-${to}`, icon: '📏', range, fromKm: from * KM_PER_MILE, toKm: to * KM_PER_MILE,
    get name() {
      const unit = units.value === 'km' ? 'km' : to === 1 ? 'mile' : 'miles'
      return from ? `${inUnits(from)} to ${inUnits(to)} ${unit}` : `Within ${inUnits(to)} ${unit}`
    },
    count: (saved) => Object.values(saved?.close ?? {}).reduce((sum, game) => sum + (game[range] ?? 0), 0),
  }
  const { tiers } = levels(track, [10, 50, 200, 500])
  return Object.assign(track, { tiers }) // not a copy, so the name follows the units
}
export const CLOSE_TRACKS = [[10, 100], [1, 10], [0, 1]].map(closeTrack)

/** How many players a challenge needs for a win to count for the Wins badge. First win needs only one other. */
const WIN_PLAYERS = 3
const bigWins = (saved) => Object.values(saved?.wins ?? {}).filter((players) => players >= WIN_PLAYERS && players !== true).length

/** The badges with levels, each shown as one badge that moves up. */
export const TRACKS = [
  levels({
    id: 'right', icon: '📍', name: 'Right guesses', about: 'Put your pin in the right country, as often as you can', count: rightGuesses,
  }, [50, 200, 500, 1000]),
  levels({
    id: 'countries', icon: '🗺️', name: 'Different countries', about: `Put your pin in the right country, for up to all ${PICKABLE_COUNTRIES.size} the game picks`, count: countriesFound,
  }, [25, 50, 100, PICKABLE_COUNTRIES.size]),
  levels({
    id: 'wins', icon: '🏆', name: 'Wins', about: `Come first in a challenge with ${WIN_PLAYERS} or more players`, count: bigWins,
  }, [5, 20, 50, 100]),
  ...CLOSE_TRACKS,
]
/** Every badge that can be saved, each level on its own. */
export const ALL_BADGES = [...BADGES, ...TRACKS.flatMap((t) => t.tiers)]

/** Where a player is on a track: { count, tier: the highest level earned, next: the one after it }. */
export function trackLevel({ count, tiers }, saved) {
  const reached = tiers.findLastIndex((t) => saved?.badges?.[t.id])
  return { count: count(saved), tier: tiers[reached], next: tiers[reached + 1] }
}

/** Where a game's streak is saved in a player's record: The Daily's from before there were others, or one of its own. */
export const streakPath = (track) => (track === THE_DAILY ? 'streak' : `streaks/${track}`)
/** A game's streak in a player's saved record. */
export const streakOf = (saved, track) => (track === THE_DAILY ? saved?.streak : saved?.streaks?.[track]) ?? null

/** The streak after finishing one of the day's games for `day`: one more if the last was the day before, else 1. */
export function nextStreak(streak, day) {
  if (streak?.lastDay >= day) return { count: streak.count, best: streak.best, lastDay: streak.lastDay }
  const count = streak?.lastDay === previousDay(day) ? streak.count + 1 : 1
  return { count, best: Math.max(count, streak?.best ?? 0), lastDay: day }
}

/** The streak as it stands on `day`: still alive if the last daily was yesterday's or later (tomorrow's, for a friend whose day has started). */
export const streakNow = (streak, day) =>
  streak?.lastDay >= previousDay(day) ? streak.count : 0

/** How long a saved streak was once `day` was finished, or 0 if it doesn't take that day in: it came before this run, or isn't counted yet. */
export function streakOn(streak, day) {
  if (!(streak?.lastDay >= day)) return 0
  return Math.max(0, streak.count - daysBetween(day, streak.lastDay))
}

/**
 * What a finished challenge earns: { badges, countries, right, close, streak }.
 * `game` is the challenge's code, the player's rounds and total, plus the country of each round the pin was in the right one for (else null) and
 * the day and `track`, if it was one of a day's games. `saved` is what the player has so far.
 */
export function gameBadges({ code, rounds, total, countries = [], daily, track = THE_DAILY }, saved) {
  const has = (id) => Boolean(saved.badges?.[id])
  const badges = []
  const within = (km) => rounds.filter((r) => !r.timedOut && r.distanceKm != null && r.distanceKm <= km).length
  if (rounds.some((r) => !r.timedOut && r.score >= MAX_ROUND_SCORE)) badges.push('spot-on')
  if (rounds.length === 5 && total >= 25000) badges.push('perfect')
  const seen = new Set(Object.keys(saved.countries ?? {}).filter((key) => PICKABLE_KEYS.has(key)))
  const added = [...new Set(countries.filter(Boolean).map(countryKey))].filter((key) => PICKABLE_KEYS.has(key) && !seen.has(key))
  const right = countries.filter(Boolean).length
  const close = Object.fromEntries(CLOSE_TRACKS.map(({ range, fromKm, toKm }) => [range, within(toKm) - (fromKm && within(fromKm))]).filter(([, n]) => n))
  // Saved by challenge, so a board opened again counts once.
  const after = {
    right: { ...saved.right, [code]: right },
    close: { ...saved.close, [code]: close },
    countries: { ...saved.countries, ...Object.fromEntries(added.map((key) => [key, true])) },
  }
  for (const { count, tiers } of TRACKS) badges.push(...tiers.filter((t) => count(after) >= t.at).map((t) => t.id))
  const streak = daily ? nextStreak(streakOf(saved, track), daily) : null
  const main = track === THE_DAILY // the only one whose streak has badges
  if (main && streak?.count >= 7) badges.push('streak-7')
  if (main && streak?.count >= 30) badges.push('streak-30')
  return { badges: badges.filter((id) => !has(id)), countries: added, right, close, streak }
}

/**
 * Whether a closed challenge's board is a new win for this player, and the
 * badges it earns. A win is coming first with at least one other player.
 */
export function winBadges(code, { closed, players, myPlace }, saved) {
  // An older version saved true, without the number of players: that one is saved again.
  const win = closed && players >= 2 && myPlace === 1 && typeof saved.wins?.[code] !== 'number'
  if (!win) return { win: false, badges: [] }
  const track = TRACKS.find((t) => t.id === 'wins')
  const count = track.count({ wins: { ...saved.wins, [code]: players } })
  const badges = ['first-win', ...track.tiers.filter((t) => count >= t.at).map((t) => t.id)].filter((id) => !saved.badges?.[id])
  return { win: true, badges }
}
