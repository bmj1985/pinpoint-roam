import { loadGoogleMaps } from './googleMaps'
import { randomPointIn } from './regions'
import { belongsTo, loadPickArea, pickPlace, randomPointInPlace, searchRadiusM } from './pickAreas'

const MAX_ATTEMPTS = 40
// Points tried in one country (or US state) before picking another.
const TRIES_PER_PLACE = 4
// Old-style search radius, for when the outlines can't be loaded.
const FALLBACK_RADIUS_M = 50_000

// Words in a pano's place name that point to open water.
const WATERY = /\b(ocean|sea|reef|underwater|ferry|cruise|boat|harbou?r|marina|strait|channel)\b/i

/**
 * Keeps players off open water. Google's own imagery includes one-off shots
 * out at sea and underwater: those stand alone, with no link to neighbouring
 * photos. Anything linked (roads, trails, beaches, boat trips along a coast)
 * counts, unless its place name says it's out on the water.
 */
function looksLikeLand(data) {
  if (!data.links?.length) return false
  return !WATERY.test(data.location?.description ?? '')
}

/**
 * Finds a random official Google outdoor panorama in the chosen region.
 * Picks a country (a state, for the USA) with odds by its size, softened by
 * WEIGHT_EXPONENT, then a random point inside it, and asks StreetViewService
 * for the nearest pano within a radius that grows with the country's size.
 * The pano has to be inside that country. Resolves with
 * { panoId, lat, lng, description }.
 */
export async function findRandomPanorama(regionKey = 'world') {
  const maps = await loadGoogleMaps()
  const { StreetViewService, StreetViewSource, StreetViewPreference } =
    await maps.importLibrary('streetView')
  const { spherical } = await maps.importLibrary('geometry')
  const service = new StreetViewService()
  // Without the outlines (offline, say), fall back to the region's boxes.
  const area = await loadPickArea(regionKey).catch(() => null)

  let place = null
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (area && attempt % TRIES_PER_PLACE === 0) place = pickPlace(area)
    const location = place ? randomPointInPlace(place) : randomPointIn(regionKey)
    const radius = place ? searchRadiusM(place) : FALLBACK_RADIUS_M
    try {
      const { data } = await service.getPanorama({
        location,
        radius,
        sources: [StreetViewSource.GOOGLE],
        preference: StreetViewPreference.NEAREST,
      })
      const latLng = data.location?.latLng
      // Skip user-contributed photospheres and indoor panos that slip through.
      if (!latLng || !/google/i.test(data.copyright ?? '')) continue
      if (!looksLikeLand(data)) continue
      // Google occasionally answers with a pano far from the point asked for
      // (one landed in the Indian Ocean for an Africa game), so skip those.
      if (spherical.computeDistanceBetween(location, latLng) > radius * 1.2) continue
      const position = { lat: latLng.lat(), lng: latLng.lng() }
      if (place && !belongsTo(area, place, position)) continue
      return {
        panoId: data.location.pano,
        ...position,
        description: data.location.description ?? '',
      }
    } catch {
      // ZERO_RESULTS: nothing within the radius, so try another point.
    }
  }
  throw new Error('Could not find a Street View location. Please try again.')
}
