import { loadGoogleMaps } from './googleMaps'
import { randomPointIn } from './regions'

const SEARCH_RADIUS_M = 50_000
const MAX_ATTEMPTS = 25

// Words in a pano's place name that point to open water.
const WATERY = /\b(ocean|sea|reef|underwater|ferry|cruise|boat|harbou?r|marina|strait|channel)\b/i

/**
 * Keeps players on land. Google's own imagery includes boat trips, ferries and
 * underwater dives: those are single shots or sequences with no road or place
 * name. A real roadside pano is linked to its neighbours and, outside the few
 * places where Google leaves roads unnamed, has a street or place name.
 */
function looksLikeLand(data, box) {
  if (!data.links?.length) return false
  const name = data.location?.description ?? ''
  if (WATERY.test(name)) return false
  return Boolean(name) || Boolean(box?.unnamedRoads)
}

/**
 * Finds a random official Google outdoor panorama in the chosen region by
 * sampling random points and asking StreetViewService for the nearest pano.
 * Resolves with { panoId, lat, lng, description }.
 */
export async function findRandomPanorama(regionKey = 'world') {
  const maps = await loadGoogleMaps()
  const { StreetViewService, StreetViewSource, StreetViewPreference } =
    await maps.importLibrary('streetView')
  const { spherical } = await maps.importLibrary('geometry')
  const service = new StreetViewService()

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { box, ...location } = randomPointIn(regionKey)
    try {
      const { data } = await service.getPanorama({
        location,
        radius: SEARCH_RADIUS_M,
        sources: [StreetViewSource.GOOGLE],
        preference: StreetViewPreference.NEAREST,
      })
      const latLng = data.location?.latLng
      // Skip user-contributed photospheres and indoor panos that slip through.
      if (!latLng || !/google/i.test(data.copyright ?? '')) continue
      if (!looksLikeLand(data, box)) continue
      // Google occasionally answers with a pano far from the point asked for
      // (one landed in the Indian Ocean for an Africa game), so skip those.
      if (
        spherical.computeDistanceBetween(location, latLng) >
        SEARCH_RADIUS_M * 1.2
      )
        continue
      return {
        panoId: data.location.pano,
        lat: latLng.lat(),
        lng: latLng.lng(),
        description: data.location.description ?? '',
      }
    } catch {
      // ZERO_RESULTS: nothing within the radius, so try another point.
    }
  }
  throw new Error('Could not find a Street View location. Please try again.')
}
