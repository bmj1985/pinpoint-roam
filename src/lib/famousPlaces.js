import PLACES from './famousPlaces.json'
import { FAMOUS } from './famous.js'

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
 * A place for a round. Never one in `avoid` (this game's), and none this
 * browser has shown lately unless every other has been.
 */
export function pickFamous({ avoid = [], places = FAMOUS_PLACES, random = Math.random } = {}) {
  const seen = seenFamous()
  const fresh = places.filter((p) => !avoid.includes(p.id))
  const pool = [fresh.filter((p) => !seen.includes(p.id)), fresh, places].find((list) => list.length)
  if (!pool) throw new Error('No famous places to play.')
  return asLocation(pool[Math.floor(random() * pool.length)])
}

/** `count` different places, for a challenge. */
export function pickFamousSet(count, { avoid = [], places = FAMOUS_PLACES } = {}) {
  const picked = []
  for (let i = 0; i < count; i++) picked.push(pickFamous({ avoid: [...avoid, ...picked.map((p) => p.place)], places }))
  return picked
}
