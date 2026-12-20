import { PICK_AREAS, contains, makePlace, pickAreaConfig } from './pickAreas'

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

// Antarctica's outline wraps the pole, which Google draws as a band across
// the whole map, so it's left unshaded (and so open to pins).
const isGrey = (feature, regionKey, movement) =>
  feature.properties.name !== 'Antarctica' && !playable(feature, regionKey, movement)

let countries

/** Loads the country shapes once, on first use (about 100 KB, bundled with the game). */
async function loadCountries() {
  if (!countries) {
    countries = Promise.all([import('world-atlas/countries-110m.json'), import('topojson-client')]).then(
      ([{ default: topology }, { feature }]) => feature(topology, topology.objects.countries),
    )
  }
  return countries
}

/**
 * Greys out the countries the game can't drop you in, on a guess map. The
 * shading ignores clicks, so a pin can still go anywhere. `stillWanted` is
 * checked once the shapes load, in case the map has moved on by then.
 */
export async function shadeUnplayableCountries(map, { region = 'world', movement } = {}, stillWanted = () => true) {
  const world = await loadCountries()
  if (!stillWanted()) return []
  const greyed = { ...world, features: world.features.filter((f) => isGrey(f, region, movement)) }
  const features = map.data.addGeoJson(greyed) ?? []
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

/** Keeps a ring's longitudes continuous, so one across the date line runs past 180° as pickAreas expects. */
function unwrap(ring) {
  let shift = 0
  return ring.map(([lng, lat], i) => {
    if (i > 0) {
      const jump = lng + shift - (ring[i - 1][0] + shift)
      if (jump > 180) shift -= 360
      else if (jump < -180) shift += 360
    }
    return [lng + shift, lat]
  }).map(([lng, lat], _, all) => [all.some(([x]) => x < -180) ? lng + 360 : lng, lat])
}

const toPolygons = ({ type, coordinates }) =>
  (type === 'Polygon' ? [coordinates] : type === 'MultiPolygon' ? coordinates : []).map((rings) => rings.map(unwrap))

const greyAreas = {}

/**
 * The grey country at a point on the guess map, by name, or null where a pin
 * may go: a playable country, or off every outline (open water, or a coast
 * the simplified outlines miss). Uses the same shapes the shading draws.
 */
export async function greyCountryAt(point, { region = 'world', movement } = {}) {
  const key = `${region}:${movement}`
  greyAreas[key] ??= loadCountries().then((world) =>
    world.features
      .filter((f) => isGrey(f, region, movement))
      .map((f) => makePlace(f.properties.name, toPolygons(f.geometry))),
  )
  greyAreas[key].catch(() => delete greyAreas[key])
  const places = await greyAreas[key]
  return places.find((place) => contains(place, point))?.name ?? null
}
