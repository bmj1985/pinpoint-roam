import { countryAt } from './pickAreas.js'
import { previousDay } from './daily.js'
import { loadFamousPlaces } from './famous.js'

/**
 * The countries of the last rounds played in this browser, in any kind of
 * game, which a new World or Famous places game leaves out. Few, so that knowing
 * them says little about where a round can be. Only rounds already guessed count,
 * so the list never holds a place still to come.
 */
export const RECENT_ROUNDS = 5
const KEY = 'pinpoint-roam:recent-countries'

export function recentCountries() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(list) ? list.slice(-RECENT_ROUNDS) : []
  } catch {
    return []
  }
}

/** The country a landmark is listed in, or undefined for any other place. */
const landmarkCountry = async ({ place }) => place && (await loadFamousPlaces()).famousPlace(place)?.in

/** Whether a place found ahead of time is in a country played since. */
export const playedSince = async (location) => recentCountries().includes(location.country ?? (await landmarkCountry(location)))

/** Adds the country of a round just played. The USA region names the state picked, not the country. */
export async function rememberCountry(location, region) {
  try {
    const name = (region !== 'usa' && location.country) || (await landmarkCountry(location)) || (await countryAt(location))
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
