import { loadGoogleMaps } from './googleMaps'
import { loadGreyAreas, loadKashmir } from './countryShading'
import { loadPlaceIds } from './googleBorders'
import { FAMOUS } from './famous'

const LIBRARIES = ['core', 'maps', 'marker', 'streetView', 'geometry']

/**
 * Fetches what a round needs while the player is still on the screen before
 * it, so the first round's view, map and pin don't wait for downloads while
 * the clock runs: Google's libraries, and the outlines of the grey countries.
 * It makes no map or Street View viewer, which is what Google counts and
 * bills, so it uses none of the daily loads. Whatever fails here is simply
 * fetched again when it's needed.
 */
export function warmUp({ region, movement }) {
  const google = loadGoogleMaps().then((maps) => Promise.all(LIBRARIES.map((name) => maps.importLibrary(name))))
  const shading = region === FAMOUS ? [] : [loadGreyAreas(region, movement), loadPlaceIds(), loadKashmir()]
  return Promise.allSettled([google, ...shading])
}
