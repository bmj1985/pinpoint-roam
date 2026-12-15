import { PICK_AREAS, pickAreaConfig } from './pickAreas'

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
  if (!stillWanted()) return
  // Antarctica's outline wraps the pole, which Google draws as a band across
  // the whole map, so it's left unshaded.
  const greyed = {
    ...world,
    features: world.features.filter((f) => f.properties.name !== 'Antarctica' && !playable(f, region, movement)),
  }
  map.data.addGeoJson(greyed)
  map.data.setStyle({
    clickable: false,
    fillColor: '#111827',
    fillOpacity: 0.45,
    strokeColor: '#111827',
    strokeOpacity: 0.25,
    strokeWeight: 0.5,
  })
}
