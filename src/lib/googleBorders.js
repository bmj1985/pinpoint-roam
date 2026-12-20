import { playable } from './countryShading'

/**
 * Google's place IDs for the countries to grey, with Google's name for each,
 * from a table of our country names to Google's (countryPlaceIds.json). Google
 * sometimes draws as one country what we have as two (Somaliland in Somalia,
 * Northern Cyprus in Cyprus): it stays clear if any part of it is in play.
 * A place matched to another country we have by that name (a spot in tiny
 * Macao or Monaco that Google put in China or France) is left out, so it can't
 * clear its neighbour.
 */
export function greyPlaceIds(table, region, movement) {
  const grey = new Map()
  const clear = new Set()
  for (const [name, { id, name: googleName }] of Object.entries(table)) {
    if (googleName !== name && table[googleName]?.id === id) continue
    if (playable({ properties: { name } }, region, movement)) clear.add(id)
    else grey.set(id, googleName)
  }
  for (const id of clear) grey.delete(id)
  return grey
}

/** The table of Google's country IDs; empty until scripts/build-country-place-ids.mjs has run. */
export const loadPlaceIds = () => import('./countryPlaceIds.json').then((m) => m.default)
