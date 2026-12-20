import { PICK_AREAS, contains, loadFile, loadPickArea, makePlace, pickAreaConfig } from './pickAreas'

/**
 * Whether to leave this country clear for the chosen region: the countries the
 * game picks spots in (for the USA region, the USA itself). No move rounds
 * clear more of them.
 */
export function playable(feature, regionKey, movement) {
  const { name } = feature.properties
  if (regionKey === 'usa') return name === PICK_AREAS.usa.parent
  const area = pickAreaConfig(regionKey, movement)
  return area.names.has(name) && !area.shadeGrey?.has(name)
}

// Antarctica isn't in the outlines file: its outline wraps the pole, which
// Google would draw as a band across the whole map, so it stays open to pins.

const RAD = Math.PI / 180
const inBox = ([s, w, n, e], { lat, lng }) => lat >= s && lat <= n && lng >= w && lng <= e
const polygonBox = (rings) => {
  const lngs = rings[0].map(([lng]) => lng)
  const lats = rings[0].map(([, lat]) => lat)
  return [Math.min(...lats), Math.min(...lngs), Math.max(...lats), Math.max(...lngs)]
}

const greyAreas = {}

/**
 * The grey countries for a region, from the same detailed outlines the game
 * picks spots from (public/geo/countries.json), so the grey follows the real
 * borders. A country greyed only for the look (France in Africa) keeps its
 * parts inside the region clear (Réunion, Mayotte).
 */
function loadGreyAreas(region, movement) {
  const key = `${region}:${movement}`
  greyAreas[key] ??= (async () => {
    const [countries, area] = await Promise.all([loadFile('countries'), loadPickArea(region, movement)])
    const clip = area.config.clip
    const grey = countries
      .filter((c) => !playable({ properties: { name: c.name } }, region, movement))
      .map((c) => {
        const keepClear = clip && area.config.shadeGrey?.has(c.name)
        const polygons = keepClear ? c.polygons.filter((p) => !boxInside(polygonBox(p), clip)) : c.polygons
        return makePlace(c.name, polygons)
      })
      .filter((p) => p.parts.length)
    return { grey, inPlay: area.places }
  })()
  greyAreas[key].catch(() => delete greyAreas[key])
  return greyAreas[key]
}

const boxInside = ([s, w, n, e], box) => inBox(box, { lat: s, lng: w }) && inBox(box, { lat: n, lng: e })

/** Wraps longitudes past 180° (outlines across the date line) back onto the map. */
const wrap = ([lng, lat]) => [lng > 180 ? lng - 360 : lng, lat]

const toFeature = (place) => ({
  type: 'Feature',
  properties: { name: place.name },
  geometry: { type: 'MultiPolygon', coordinates: place.parts.map((p) => p.rings.map((r) => r.map(wrap))) },
})

/**
 * Greys out the countries the game can't drop you in, on a guess map. The
 * shading ignores clicks; greyCountryAt decides where a pin may go.
 * `stillWanted` is checked once the shapes load, in case the map has moved on by then.
 */
export async function shadeUnplayableCountries(map, { region = 'world', movement } = {}, stillWanted = () => true) {
  const { grey } = await loadGreyAreas(region, movement)
  if (!stillWanted()) return []
  const features = map.data.addGeoJson({ type: 'FeatureCollection', features: grey.map(toFeature) }) ?? []
  map.data.setStyle({
    clickable: false,
    fillColor: '#111827',
    fillOpacity: 0.45,
    strokeColor: '#111827',
    strokeOpacity: 0.25,
    strokeWeight: 0.5,
  })
  return features
}

const FLASH_MS = 700

/** Briefly highlights a grey country (the features shadeUnplayableCountries returned). */
export function flashCountry(map, features, name) {
  const shapes = features.filter((f) => f.getProperty('name') === name)
  for (const f of shapes) {
    map.data.overrideStyle(f, { fillOpacity: 0.8, strokeColor: '#f8fafc', strokeOpacity: 0.9, strokeWeight: 2 })
  }
  setTimeout(() => shapes.forEach((f) => map.data.revertStyle(f)), FLASH_MS)
}

/**
 * How close to an in-play country a click still counts, in km. Every spot the
 * game picks is inside an in-play outline (or off every outline, on a coast),
 * so a pin can always go where the answer is; this margin also forgives a
 * click right on the border line.
 */
export const BORDER_MARGIN_KM = 5

const PROBES = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]]

function nearInPlay(inPlay, point) {
  const dLat = BORDER_MARGIN_KM / 111
  const dLng = dLat / Math.max(0.1, Math.cos(point.lat * RAD))
  const probes = [point, ...PROBES.map(([y, x]) => ({ lat: point.lat + y * dLat, lng: point.lng + x * dLng }))]
  return probes.some((p) => inPlay.some((place) => contains(place, p)))
}

/**
 * The grey country at a point on the guess map, by name, or null where a pin
 * may go: in or near a playable country, or off every outline (open water, or
 * a coast the simplified outlines miss). Uses the same shapes the shading draws.
 */
export async function greyCountryAt(point, { region = 'world', movement } = {}) {
  const { grey, inPlay } = await loadGreyAreas(region, movement)
  const country = grey.find((place) => contains(place, point))
  if (!country || nearInPlay(inPlay, point)) return null
  return country.name
}
