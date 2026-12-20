// Builds src/lib/countryPlaceIds.json: Google's place ID for each country in
// public/geo/countries.json, so the guess map can grey countries with Google's
// own borders. Looks up three spots inside each country (reverse geocoding)
// and keeps the country Google names most often. Run once, with a server-only
// key that has the Geocoding API (never the site's own key):
//   GEOCODING_KEY=... node scripts/build-country-place-ids.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const key = process.env.GEOCODING_KEY
if (!key) throw new Error('Set GEOCODING_KEY to a server-only key with the Geocoding API.')

const decode = (flat) => {
  const ring = []
  for (let i = 0, x = 0, y = 0; i < flat.length; i += 2) ring.push([(x += flat[i]) / 100, (y += flat[i + 1]) / 100])
  return ring
}

/** Even-odd test against a polygon's rings. */
function inside(rings, x, y) {
  let hit = false
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
    }
  return hit
}

/** A random spot in the country's biggest piece (by its box), or a corner of it. */
function spotIn(polygons) {
  const box = (rings) => {
    const xs = rings[0].map(([x]) => x), ys = rings[0].map(([, y]) => y)
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }
  const size = (b) => (b[2] - b[0]) * (b[3] - b[1])
  const rings = polygons.sort((a, b) => size(box(b)) - size(box(a)))[0]
  const [w, s, e, n] = box(rings)
  for (let i = 0; i < 1000; i++) {
    const x = w + Math.random() * (e - w), y = s + Math.random() * (n - s)
    if (inside(rings, x, y)) return { lat: y, lng: x > 180 ? x - 360 : x }
  }
  const [x, y] = rings[0][0]
  return { lat: y, lng: x > 180 ? x - 360 : x }
}

// The same spots on every run.
let seed = 1
Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

async function countryAt({ lat, lng }) {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&result_type=country&key=${key}`
  const body = await (await fetch(url)).json()
  if (body.status === 'ZERO_RESULTS') return null
  if (body.status !== 'OK') throw new Error(`Geocoding said ${body.status}: ${body.error_message ?? ''}`)
  const [result] = body.results
  return { id: result.place_id, name: result.address_components[0].long_name }
}

const countries = JSON.parse(readFileSync('public/geo/countries.json', 'utf8'))
const table = {}
for (const { name, polygons } of countries) {
  const shapes = polygons.map((p) => p.map(decode))
  const found = []
  for (let i = 0; i < 3; i++) {
    const hit = await countryAt(spotIn(shapes))
    if (hit) found.push(hit)
  }
  const counts = {}
  for (const f of found) counts[f.id] = (counts[f.id] ?? 0) + 1
  const best = found.sort((a, b) => counts[b.id] - counts[a.id])[0]
  if (best) table[name] = best
  console.log(`${name}: ${best ? `${best.name} (${best.id})` : 'no country found'}`)
}
writeFileSync('src/lib/countryPlaceIds.json', `${JSON.stringify(table, null, 1)}\n`)
console.log(`Saved ${Object.keys(table).length} of ${countries.length} countries.`)
