import PLACES from './famousPlaces.json'
import { FAMOUS } from './famous.js'
import { drawByWeight, mostSmall, SMALL_KM2, worldWeight } from './pickAreas.js'
import { recentCountries } from './recentCountries.js'

/**
 * The "Famous places" region: every round is a well-known landmark, seen
 * from Google's own Street View and facing it. The places are picked ahead
 * of time (famousLandmarks.json, checked by scripts/build-famous-places.mjs),
 * so finding one costs no lookups.
 */
export { FAMOUS }
export const FAMOUS_PLACES = PLACES

const byId = new Map(PLACES.map((p) => [p.id, p]))
export const famousPlace = (id) => byId.get(id)

/** "Eiffel Tower, Paris, France"; a city named like its country only once. */
export const placeLabel = ({ name, city, country }) =>
  [name, ...new Set([city, country].filter(Boolean))].join(', ')

const SEEN_KEY = 'pinpoint-roam:famous-seen'
/** How many recent places this browser steers clear of. */
export const SEEN_LIMIT = Math.max(10, Math.floor(PLACES.length / 2))

export function seenFamous() {
  try {
    const list = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

/** Notes places as shown, newest last. */
export function rememberSeen(ids) {
  const list = [...seenFamous().filter((id) => !ids.includes(id)), ...ids].slice(-SEEN_LIMIT)
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(list))
  } catch {
    // Private browsing with storage off: places may just come round sooner.
  }
}

/** A round's location for a place: where to stand and which way to face. */
const asLocation = ({ id, panoId, lat, lng, heading, pitch }) => ({ panoId, lat, lng, heading, pitch, place: id })

/**
 * A place for a round. Its country is picked first, by the World's rules (see
 * pickPlace): larger ones are likelier, none comes up twice in a game or sits
 * in `recent` (the last rounds'), and a game of so many `rounds` has only its
 * share of small ones. Then it's any of that country's places: never one in
 * `avoid` (this game's), and none this browser has shown lately, unless
 * nothing else keeps to the rules.
 */
export function pickFamous({ avoid = [], recent = recentCountries(), rounds = Infinity, places = FAMOUS_PLACES, random = Math.random } = {}) {
  const seen = seenFamous()
  const small = (p) => p.km2 < SMALL_KM2
  const played = places.filter((p) => avoid.includes(p.id))
  const taken = new Set(played.map((p) => p.in))
  const enoughSmall = new Set(played.filter(small).map((p) => p.in)).size >= mostSmall(rounds)
  const unplayed = places.filter((p) => !avoid.includes(p.id))
  const elsewhere = unplayed.filter((p) => !taken.has(p.in))
  const allowed = elsewhere.filter((p) => !recent.includes(p.in) && !(enoughSmall && small(p)))
  const pool = [allowed.filter((p) => !seen.includes(p.id)), allowed, elsewhere, unplayed, places].find((list) => list.length)
  if (!pool) throw new Error('No famous places to play.')
  const sizes = new Map(pool.map((p) => [p.in, p.km2]))
  const country = drawByWeight([...sizes].map(([name, km2]) => ({ name, weight: worldWeight(km2) })), random).name
  const there = pool.filter((p) => p.in === country)
  return asLocation(there[Math.floor(random() * there.length)])
}

/** `count` different places, for a challenge. */
export function pickFamousSet(count, { recent, places = FAMOUS_PLACES } = {}) {
  const picked = []
  for (let i = 0; i < count; i++) picked.push(pickFamous({ avoid: picked.map((p) => p.place), recent, rounds: count, places }))
  return picked
}
