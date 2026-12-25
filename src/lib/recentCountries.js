import { countryAt } from './pickAreas'
import { previousDay } from './daily'

/**
 * The countries of the last rounds played in this browser, in any kind of
 * game, which a new World game leaves out. Only rounds already guessed count,
 * so the list never holds a place still to come.
 */
export const RECENT_ROUNDS = 10
const KEY = 'pinpoint-roam:recent-countries'

export function recentCountries() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(list) ? list.slice(-RECENT_ROUNDS) : []
  } catch {
    return []
  }
}

/** Adds the country of a round just played. The USA region names the state picked, not the country. */
export async function rememberCountry({ lat, lng, country }, region) {
  try {
    const name = (region !== 'usa' && country) || (await countryAt({ lat, lng }))
    if (name) localStorage.setItem(KEY, JSON.stringify([...recentCountries(), name].slice(-RECENT_ROUNDS)))
  } catch {
    // No outlines, or the browser won't store it: that round just isn't left out.
  }
}

/**
 * The countries of a daily track's rounds over the days before `day`, which a
 * new day leaves out. Everyone plays the same places, so this goes by the days
 * before, never by what the player who happens to find them has seen.
 * `placesOf(day)` resolves with a day's places, if it had any.
 */
export async function countriesBefore(day, rounds, placesOf) {
  const days = []
  for (let d = previousDay(day); days.length < Math.ceil(RECENT_ROUNDS / rounds); d = previousDay(d)) days.push(d)
  const places = await Promise.all(days.map((d) => Promise.resolve(placesOf(d)).catch(() => null)))
  const latest = places.flatMap((list) => Object.values(list ?? {}).reverse()).slice(0, RECENT_ROUNDS)
  const names = await Promise.all(latest.map((place) => countryAt(place).catch(() => null)))
  return names.filter(Boolean)
}
