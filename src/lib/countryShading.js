import { REGIONS } from './regions'

/**
 * Countries with official Google Street View coverage, by their names in
 * Natural Earth's 1:110m country shapes (as shipped in the world-atlas package).
 * Approximate and hand-kept: coverage changes over time.
 */
export const STREET_VIEW_COUNTRIES = new Set([
  // Americas
  'United States of America', 'Canada', 'Mexico', 'Guatemala', 'Puerto Rico', 'Dominican Rep.',
  'Colombia', 'Ecuador', 'Peru', 'Bolivia', 'Chile', 'Argentina', 'Uruguay', 'Brazil',
  // Europe
  'United Kingdom', 'Ireland', 'Iceland', 'Norway', 'Sweden', 'Finland', 'Denmark', 'Estonia', 'Latvia',
  'Lithuania', 'Poland', 'Germany', 'Netherlands', 'Belgium', 'Luxembourg', 'France', 'Spain', 'Portugal',
  'Italy', 'Switzerland', 'Austria', 'Czechia', 'Slovakia', 'Hungary', 'Slovenia', 'Croatia',
  'Bosnia and Herz.', 'Serbia', 'Montenegro', 'Macedonia', 'Albania', 'Greece', 'Bulgaria', 'Romania',
  'Ukraine', 'Russia', 'Kosovo',
  // Asia and the Middle East
  'Turkey', 'Israel', 'Palestine', 'Jordan', 'Lebanon', 'United Arab Emirates', 'Qatar', 'Oman',
  'Kazakhstan', 'Kyrgyzstan', 'Mongolia', 'India', 'Sri Lanka', 'Bangladesh', 'Bhutan', 'Nepal',
  'Thailand', 'Cambodia', 'Laos', 'Vietnam', 'Malaysia', 'Indonesia', 'Philippines',
  'Japan', 'South Korea', 'Taiwan',
  // Africa
  'South Africa', 'Lesotho', 'eSwatini', 'Botswana', 'Namibia', 'Kenya', 'Uganda', 'Rwanda', 'Tanzania',
  'Ghana', 'Nigeria', 'Senegal', 'Tunisia', 'Madagascar',
  // Some coverage near borders the game's African areas reach over
  'Togo', 'Mauritania', 'Mozambique',
  // Oceania
  'Australia', 'New Zealand',
])

/** [south, west, north, east] around every point of a GeoJSON geometry. */
function bounds(geometry) {
  let s = 90, w = 180, n = -90, e = -180
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1])
    } else c.forEach(walk)
  }
  walk(geometry.coordinates)
  return [s, w, n, e]
}

// The game snaps to the nearest pano up to 50 km away, so a box reaches about
// half a degree past its edges into neighbouring countries.
const REACH = 0.5
const overlaps = (a, b) =>
  a[0] <= b[2] + REACH && b[0] - REACH <= a[2] && a[1] <= b[3] + REACH && b[1] - REACH <= a[3]

/**
 * Whether to leave this country clear for the chosen region. World mode clears
 * every country with Street View; the other regions also need the country to
 * be within reach of one of their boxes.
 */
export function playable(feature, regionKey) {
  if (!STREET_VIEW_COUNTRIES.has(feature.properties.name)) return false
  if (!REGIONS[regionKey] || regionKey === 'world') return true
  const { boxes } = REGIONS[regionKey]
  const b = bounds(feature.geometry)
  return boxes.some(({ box }) => overlaps(b, box))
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
 * shading ignores clicks, so a pin can still go anywhere.
 */
export async function shadeUnplayableCountries(map, regionKey = 'world') {
  const world = await loadCountries()
  // Antarctica's outline wraps the pole, which Google draws as a band across
  // the whole map, so it's left unshaded.
  const greyed = {
    ...world,
    features: world.features.filter((f) => f.properties.name !== 'Antarctica' && !playable(f, regionKey)),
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
