import { loadGoogleMaps } from './googleMaps'
import { randomPointIn } from './regions'
import { belongsTo, countryAt, loadPickArea, onLandOf, pickPlace, prepareBorders, randomPointInPlace, searchRadiusM, within } from './pickAreas'
import { NO_MOVE } from './movement'
import { findStretch } from './stretch'
import { LONG_GAME } from './rounds'
import { FAMOUS, loadFamousPlaces } from './famous'

export const MAX_ATTEMPTS = 128
// Points tried in one country (or US state) before picking another. Many, so
// a country with patchy coverage still comes up as often as the rest: switching
// after a few misses would quietly skip it. At 16, Laos lost a quarter of its
// turns in a 25,000-round test; at 64 it should lose fewer than 1 in 200.
export const TRIES_PER_PLACE = 64
// Random points drawn in a place, looking for one inside its exact borders:
// only 3% of points in Monaco's rough outline are in Monaco.
const POINT_TRIES = 200
// A long game goes through most of the countries, the hardest ones included, so its searches get more goes.
const LONG_GAME_ATTEMPTS = 2 * MAX_ATTEMPTS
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

// Place names that point to a photo taken indoors or under water. Only a rough
// filter: many people's 360° photos are named after the photographer instead.
const INDOORS =
  /(?:^|[^\p{L}])(?:hotel|hostel|guest ?house|apartments?|suite|room|lobby|restaurant|caf[eé]|bar|pub|bistro|pizzeria|bakery|shop|store|mall|supermarket|market hall|showroom|salon|spa|gym|fitness|clinic|hospital|pharmacy|dental|office|bank|museum|gallery|studio|theat(?:er|re)|cinema|library|school|college|university|church|cathedral|mosque|temple|interior|indoors?|inside|cave|diving|scuba|snorkel\w*)(?:$|[^\p{L}])/iu
// Full 360° photos are twice as wide as they are tall; wider ones are strips
// with blank bands above and below.
const MAX_ASPECT = 2.1
const MIN_WIDTH = 3000

/**
 * Whether a pano is good enough to stand still in. People's own 360° photos
 * count here, linked to others or not.
 */
function worksStandingStill(data) {
  const name = data.location?.description ?? ''
  if (WATERY.test(name) || INDOORS.test(name)) return false
  if (/google/i.test(data.copyright ?? '')) return looksLikeLand(data)
  const { width, height } = data.tiles?.worldSize ?? {}
  return width >= MIN_WIDTH && width / height <= MAX_ASPECT
}

/**
 * Sets up the search for a region: the area it picks from (null when the
 * outlines can't be loaded, offline say), and `tryIn(place)`, which looks for
 * a pano near one random point there and resolves with it, or null.
 */
export async function createSearch(regionKey, movement) {
  const maps = await loadGoogleMaps()
  const { StreetViewService, StreetViewSource, StreetViewPreference } =
    await maps.importLibrary('streetView')
  const { spherical } = await maps.importLibrary('geometry')
  const service = new StreetViewService()
  const area = await loadPickArea(regionKey, movement).catch(() => null)
  const standingStill = movement === NO_MOVE

  /** A pano by its id, as findStretch wants it: { pano, lat, lng, links, description }. */
  async function lookUp(panoId) {
    const { data } = await service.getPanorama({ pano: panoId })
    return asStep(data)
  }
  /** The nearest of Google's own panos to a point, as findStretch wants it. */
  async function nearby(location, radius) {
    const { data } = await service.getPanorama({
      location, radius, sources: [StreetViewSource.GOOGLE], preference: StreetViewPreference.NEAREST,
    })
    return asStep(data)
  }
  const asStep = (data) => {
    const latLng = data.location?.latLng
    if (!latLng) return null
    const links = (data.links ?? []).map((link) => link?.pano).filter(Boolean)
    return { pano: data.location.pano, lat: latLng.lat(), lng: latLng.lng(), links, description: data.location.description ?? '' }
  }

  /**
   * A random point in the place: near a land border, one inside its exact
   * borders, so Google isn't asked about the country next door (the rough
   * outlines put most of Monaco in France). Checked here, for free. Null if
   * none turns up.
   */
  async function randomPoint(place) {
    for (let i = 0; i < POINT_TRIES; i++) {
      const point = randomPointInPlace(place)
      await prepareBorders(area, place, point)
      if (within(area, place, point)) return point
    }
    return null
  }

  async function tryIn(place) {
    const location = place ? await randomPoint(place) : randomPointIn(regionKey)
    if (!location) return null
    const radius = place ? searchRadiusM(place) : FALLBACK_RADIUS_M
    let data
    try {
      ;({ data } = await service.getPanorama({
        location,
        radius,
        sources: [standingStill ? StreetViewSource.DEFAULT : StreetViewSource.GOOGLE],
        preference: StreetViewPreference.NEAREST,
      }))
    } catch {
      return null // ZERO_RESULTS: nothing within the radius.
    }
    const latLng = data.location?.latLng
    if (!latLng) return null
    if (standingStill) {
      if (!worksStandingStill(data)) return null
    } else {
      // Skip user-contributed photospheres and indoor panos that slip through.
      if (!/google/i.test(data.copyright ?? '')) return null
      if (!looksLikeLand(data)) return null
    }
    // Google occasionally answers with a pano far from the point asked for
    // (one landed in the Indian Ocean for an Africa game), so skip those.
    if (spherical.computeDistanceBetween(location, latLng) > radius * 1.2) return null
    let spot = asStep(data)
    // In the country picked, by its exact borders near a land border.
    const inPlace = async (pano) => {
      if (!place) return true
      await prepareBorders(area, place, pano)
      if (!(standingStill ? onLandOf : belongsTo)(area, place, pano)) return false
      // Just off a coast by a border, it's in no outline: then only if the game will count it as this country, not the next one.
      if (area.config.file !== 'countries' || within(area, place, pano)) return true
      const name = await countryAt(pano).catch(() => null)
      return !name || name === place.name
    }
    if (!(await inPlace(spot))) return null
    if (!standingStill) {
      // Somewhere to go: not a short, cut-off section of a few photos, though a longer one just across a gap will do.
      spot = await findStretch(spot, lookUp, nearby)
      if (!spot || !(await inPlace(spot))) return null
    }
    return { panoId: spot.pano, lat: spot.lat, lng: spot.lng, description: spot.description }
  }
  return { area, tryIn }
}

/**
 * Finds a random outdoor panorama in the chosen region. Picks a country (a
 * state, for the USA) with odds by its size, softened by WEIGHT_EXPONENT (the
 * World has its own odds, see worldWeight), then
 * a random point inside it (for Move around, only in squares the coverage
 * map knows have photos), and asks StreetViewService for the nearest pano
 * within a radius that grows with the country's size. The pano has to be
 * inside that country. Normal rounds use only Google's own imagery; No move
 * rounds also take people's 360° photos, so they reach more countries. Move
 * around rounds keep off short, cut-off sections: see findStretch.
 * Resolves with { panoId, lat, lng, description, country }, `country` being
 * the place picked (missing if the outlines can't be loaded).
 *
 * `taken` is a Set of the countries (or US states) a game already has. One in
 * it is never picked, and the one found is added, unless every other country
 * is taken or had nothing to show. Searches that run at the
 * same time can share it: each holds its country while it looks there.
 * `recent` lists the countries of the rounds before this game, which the World
 * leaves out too, and `rounds` is the game's length, which limits its small
 * countries (see pickPlace).
 *
 * Famous places come from a list instead, with no search but the same rules:
 * never one in `avoid` (ids of places this game has been to). Those resolve with
 * { panoId, lat, lng, heading, pitch, place }, facing the landmark.
 */
export async function findRandomPanorama(regionKey = 'world', movement, { avoid, taken = new Set(), recent, rounds } = {}) {
  if (regionKey === FAMOUS) return (await loadFamousPlaces()).pickFamous({ avoid, recent, rounds })
  const { area, tryIn } = await createSearch(regionKey, movement)
  const failed = new Set() // places where this search found nothing
  const attempts = rounds > LONG_GAME ? LONG_GAME_ATTEMPTS : MAX_ATTEMPTS
  for (let attempt = 0; attempt < attempts; attempt += TRIES_PER_PLACE) {
    const places = area?.places.filter((p) => !failed.has(p.name))
    const place = area ? pickPlace({ places }, area.config.varied ? { taken, recent, rounds } : { taken }) : null
    // Only a country this search added is given back if nothing turns up there.
    const held = place && !taken.has(place.name)
    if (held) taken.add(place.name)
    let pano = null
    try {
      for (let i = 0; i < TRIES_PER_PLACE && !pano; i++) pano = await tryIn(place)
    } finally {
      if (held && !pano) taken.delete(place.name)
    }
    if (place && !pano) failed.add(place.name)
    if (pano) return { ...pano, ...(place && { country: place.name }) }
  }
  throw new Error('Could not find a Street View location. Please try again.')
}
