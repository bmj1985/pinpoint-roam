import { FAMOUS } from './famous'
import { greyPlaceIds, loadPlaceIds } from './googleBorders'
import { PICK_AREAS, contains, loadOutlines, loadPickArea, makePlace, pickAreaConfig } from './pickAreas'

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
export function loadGreyAreas(region, movement) {
  const key = `${region}:${movement}`
  greyAreas[key] ??= (async () => {
    const [countries, area] = await Promise.all([loadOutlines('countries'), loadPickArea(region, movement)])
    const clip = area.config.clip
    const grey = countries
      .filter((c) => !playable({ properties: { name: c.name } }, region, movement))
      .map((c) => {
        if (!clip || !area.config.shadeGrey?.has(c.name)) return c
        return makePlace(c.name, c.parts.map((p) => p.rings).filter((rings) => !boxInside(polygonBox(rings), clip)))
      })
      .filter((p) => p.parts.length)
    return { grey, inPlay: area.places }
  })()
  greyAreas[key].catch(() => delete greyAreas[key])
  return greyAreas[key]
}

/**
 * The grey and in-play areas for one game, whose places so far are `spots`. A
 * game made before a country was dropped can still have a place there: that
 * country stays clear in that game, so a pin can go where the answer is.
 */
async function areasFor({ region = 'world', movement, spots = [] }) {
  const { grey, inPlay } = await loadGreyAreas(region, movement)
  const cleared = grey.filter((country) => spots.some((spot) => contains(country, spot)))
  if (!cleared.length) return { grey, inPlay, cleared }
  return { grey: grey.filter((country) => !cleared.includes(country)), inPlay: [...inPlay, ...cleared], cleared }
}

const boxInside = ([s, w, n, e], box) => inBox(box, { lat: s, lng: w }) && inBox(box, { lat: n, lng: e })

/** Wraps longitudes past 180° (outlines across the date line) back onto the map. */
const wrap = ([lng, lat]) => [lng > 180 ? lng - 360 : lng, lat]

const toFeature = (place) => ({
  type: 'Feature',
  properties: { name: place.name },
  geometry: { type: 'MultiPolygon', coordinates: place.parts.map((p) => p.rings.map((r) => r.map(wrap))) },
})

const GREY = {
  fillColor: '#111827',
  fillOpacity: 0.45,
  strokeColor: '#111827',
  strokeOpacity: 0.25,
  strokeWeight: 0.5,
}
// In-play countries on Google's borders: too faint to see, but enough for
// their clicks to reach the country layer, so a click that reaches the map
// itself is in no Google country at all (sea, or a disputed area).
const CLEAR = { fillColor: '#ffffff', fillOpacity: 0.01, strokeOpacity: 0 }
// Google leaves Western Sahara's coast out of every country, while our
// outlines put it in Morocco: drawn and named as Western Sahara instead.
// Kashmir is striped on Google's map and in no Google country: the parts
// Pakistan and China hold, traced from that map (scripts/trace-kashmir.py),
// are drawn grey when their country is, as [lng, lat] rings.
export const loadKashmir = () => import('./kashmirAreas.json').then((m) => m.default)
const W_SAHARA_COAST = { name: 'W. Sahara', from: 'Morocco', box: [20.7, -17.2, 27.67, -8.6] }
// Places our outlines keep apart that Google draws inside another country:
// they follow that country's grey, so aren't drawn on their own.
const INSIDE_GOOGLE_COUNTRY = { 'Siachen Glacier': 'India', 'N. Cyprus': 'Cyprus' }
const FLASH = { fillOpacity: 0.8, strokeColor: '#f8fafc', strokeOpacity: 0.9, strokeWeight: 2 }

/** Google's own country borders, when the map's style has them turned on (a vector Map ID). */
function countryLayer(map) {
  try {
    const layer = map.getFeatureLayer?.('COUNTRY')
    return layer?.isAvailable ? layer : null
  } catch {
    return null
  }
}

/**
 * Greys out the countries the game can't drop you in, on a guess map: with
 * Google's own borders where the map has them, so the grey sits on the line
 * players see, or else with our outlines. Clicks pass through either way;
 * greyCountryAt decides where a pin may go. `spots` are the game's places (see
 * areasFor). `stillWanted` is checked once the
 * shapes load, in case the map has moved on by then. Resolves with the
 * shading, for flashCountry; its setMap(null) takes it off the map.
 */
export async function shadeUnplayableCountries(map, { region = 'world', movement, placeIds, spots } = {}, stillWanted = () => true) {
  if (region === FAMOUS) return null // landmarks are all over the world: greying the rest would give them away
  const layer = countryLayer(map)
  const table = layer && (placeIds ?? (await loadPlaceIds()))
  if (layer && Object.keys(table).length) {
    if (!stillWanted()) return null
    const grey = greyPlaceIds(table, region, movement)
    // The few grey places Google has no country ID for (Western Sahara,
    // Northern Cyprus) are drawn from our outlines instead, as plain polygons:
    // a Data layer, even one that ignores clicks, would swallow the clicks
    // meant for Google's country layer.
    const { grey: ours, cleared } = await areasFor({ region, movement, spots }).catch(() => ({ grey: [], cleared: [] }))
    for (const { name } of cleared) grey.delete(table[name]?.id)
    if (!stillWanted()) return null
    const missing = ours.filter((place) => !table[place.name] && !table[INSIDE_GOOGLE_COUNTRY[place.name]])
    const moroccoGrey = ours.find((place) => place.name === W_SAHARA_COAST.from)
    if (moroccoGrey && ours.some((place) => place.name === W_SAHARA_COAST.name)) {
      const coast = makePlace(W_SAHARA_COAST.name, moroccoGrey.parts.map((p) => p.rings), W_SAHARA_COAST.box)
      if (coast.parts.length) missing.unshift(coast)
    }
    const kashmir = await loadKashmir()
    for (const [name, rings] of Object.entries(kashmir))
      if (ours.some((place) => place.name === name)) missing.push(makePlace(name, rings.map((ring) => [ring])))
    if (!stillWanted()) return null
    const Polygon = globalThis.google?.maps?.Polygon
    const polygons = Polygon
      ? missing.flatMap((place) =>
          place.parts.map(
            (part) =>
              new Polygon({
                map,
                clickable: false,
                paths: part.rings.map((ring) => ring.map(wrap).map(([lng, lat]) => ({ lat, lng }))),
                ...GREY,
              }),
          ),
        )
      : []
    const shading = {
      extra: missing,
      layer,
      table,
      grey,
      region,
      movement,
      spots,
      flashing: null,
      // A new function each time, so Google styles every country again.
      restyle: () =>
        (layer.style = ({ feature }) =>
          grey.has(feature.placeId) ? (feature.placeId === shading.flashing ? { ...GREY, ...FLASH } : GREY) : CLEAR),
      setMap: () => {
        layer.style = null
        polygons.forEach((p) => p.setMap(null))
      },
    }
    shading.restyle()
    return shading
  }
  const { grey } = await areasFor({ region, movement, spots })
  if (!stillWanted()) return null
  const features = map.data.addGeoJson({ type: 'FeatureCollection', features: grey.map(toFeature) }) ?? []
  map.data.setStyle({ clickable: false, ...GREY })
  return { features, setMap: () => {} }
}

const FLASH_MS = 700

/** Briefly highlights a grey country, on the shading shadeUnplayableCountries made. */
export function flashCountry(map, shading, name) {
  if (shading?.layer) {
    const id = [...shading.grey].find(([, n]) => n === name)?.[0] ?? shading.table[name]?.id
    if (!id) return
    shading.flashing = id
    shading.restyle()
    setTimeout(() => {
      if (shading.flashing !== id) return
      shading.flashing = null
      shading.restyle()
    }, FLASH_MS)
    return
  }
  const shapes = (shading?.features ?? []).filter((f) => f.getProperty('name') === name)
  for (const f of shapes) map.data.overrideStyle(f, FLASH)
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
export async function greyCountryAt(point, { region = 'world', movement, spots } = {}) {
  if (region === FAMOUS) return null
  const { grey, inPlay } = await areasFor({ region, movement, spots })
  const country = grey.find((place) => contains(place, point))
  if (!country || nearInPlay(inPlay, point)) return null
  return country.name
}

/**
 * The grey country a click on Google's grey borders hit, by Google's name, or
 * null if a pin may go there after all: within a few km of an in-play country,
 * since the answer is picked from our own outlines, which can sit a little
 * over Google's line. Clicks off the grey never reach the country layer.
 */
export async function greyAtClick(shading, event) {
  const id = event.features?.map((f) => f.placeId).find((placeId) => shading.grey.has(placeId))
  if (!id) return null
  const point = { lat: event.latLng.lat(), lng: event.latLng.lng() }
  const { inPlay } = await areasFor(shading)
  return nearInPlay(inPlay, point) ? null : shading.grey.get(id)
}

/**
 * The grey place at a click that reached the map itself, on Google's borders:
 * in no Google country, so open sea, or a disputed area Google leaves out,
 * checked against our own outlines (Western Sahara's coast by its own name).
 */
export async function greyAtMapClick(shading, point) {
  const extra = shading.extra.find((place) => contains(place, point))
  const grey = await greyCountryAt(point, shading)
  const parent = INSIDE_GOOGLE_COUNTRY[grey]
  if (parent && playable({ properties: { name: parent } }, shading.region, shading.movement)) return null
  return grey && (extra?.name ?? grey)
}

