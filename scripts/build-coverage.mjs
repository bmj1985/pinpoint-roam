// Builds the coverage map Move around rounds draw their random points from:
// public/geo/coverage.json, which squares of each Street View country have
// Google's own photos (see src/lib/coverage.js). Run it again now and then,
// as Google adds coverage.
//
// It asks Google's Street View metadata service once a square, about 25,000
// times for the World. Google doesn't charge for metadata requests or count
// them against a quota. It needs a key that allows the Street View Static
// API, kept out of the app and out of git:
//   node scripts/build-coverage.mjs --dry-run        # just counts the squares
//   STREET_VIEW_KEY=... node scripts/build-coverage.mjs
// Progress is kept in .coverage-cache.json, so a stopped run carries on
// where it left off.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { cellBox, cellsTouching, encodeCells, gridFor } from '../src/lib/coverage.js'
import { contains, decodeRing, makePlace } from '../src/lib/pickAreas.js'
import { STREET_VIEW_COUNTRIES } from '../src/lib/streetViewCountries.js'

const root = new URL('../', import.meta.url)
// Only for trying the script out against a stand-in for Google.
const ENDPOINT = process.env.METADATA_URL ?? 'https://maps.googleapis.com/maps/api/streetview/metadata'
const OUT = process.env.COVERAGE_OUT ?? new URL('public/geo/coverage.json', root)
const CACHE = process.env.COVERAGE_CACHE ?? new URL('.coverage-cache.json', root)
const AT_ONCE = 8
// A request that hangs is given up on after this long, and tried again.
const TIMEOUT_MS = 15_000
const dryRun = process.argv.includes('--dry-run')
const key = process.env.STREET_VIEW_KEY
if (!dryRun && !key) {
  console.error('Set STREET_VIEW_KEY to a key that allows the Street View Static API, or pass --dry-run.')
  process.exit(1)
}

const shapes = JSON.parse(readFileSync(new URL('public/geo/countries.json', root), 'utf8'))
const places = shapes
  .filter((s) => STREET_VIEW_COUNTRIES.has(s.name))
  .map((s) => makePlace(s.name, s.polygons.map((p) => p.map(decodeRing))))
const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {}

const RAD = Math.PI / 180
const metresBetween = (a, b) => {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2
  return 2 * 6371e3 * Math.asin(Math.sqrt(h))
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Thrown when Google keeps saying no: progress is saved, and the run stops with Google's reason. */
class Stop extends Error {}
let refusalsInARow = 0
// Squares Google never gave a proper answer for.
let unanswered = 0

/** Whether Google has one of its own outdoor photos within reach of a square's centre. */
async function hasPhotos([s, w, n, e]) {
  const centre = { lat: (s + n) / 2, lng: (w + e) / 2 > 180 ? (w + e) / 2 - 360 : (w + e) / 2 }
  const radius = Math.ceil(metresBetween({ lat: s, lng: w }, { lat: n, lng: e }) / 2)
  const url = `${ENDPOINT}?` +
    new URLSearchParams({ location: `${centre.lat},${centre.lng}`, radius, source: 'outdoor', key })
  let last = ''
  let status = ''
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) await sleep(Math.min(30_000, 1000 * 2 ** attempt)) // a network blip, or over the rate limit
    let data
    try {
      data = await (await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })).json()
    } catch (error) {
      last = error.message
      continue
    }
    if (data.status === 'OK' || data.status === 'ZERO_RESULTS' || data.status === 'NOT_FOUND') {
      refusalsInARow = 0
      return data.status === 'OK' && /google/i.test(data.copyright ?? '') && metresBetween(centre, data.location) <= radius * 1.2
    }
    status = data.status
    last = `${data.status} ${data.error_message ?? ''}`.trim()
    if (data.status === 'REQUEST_DENIED' || data.status === 'INVALID_REQUEST') throw new Stop(`Google refused the request: ${last}`)
    if (data.status !== 'UNKNOWN_ERROR' && ++refusalsInARow >= 40) throw new Stop(`Google keeps refusing requests: ${last}`)
  }
  // Google answers some places with UNKNOWN_ERROR every time: count those as having no photos.
  if (status === 'UNKNOWN_ERROR') {
    unanswered++
    return false
  }
  throw new Stop(`No answer for one square after 6 tries: ${last}`)
}

const countries = {}
let total = 0
for (const place of places) {
  const grid = gridFor(place)
  const squares = cellsTouching(place, grid, contains)
  total += squares.length
  if (dryRun) {
    console.log(`${place.name}: ${squares.length} squares of ${(grid.dLat * 111.195).toFixed(1)} km`)
    continue
  }
  const gridKey = JSON.stringify(grid)
  const done = cache[place.name]?.grid === gridKey ? cache[place.name] : { grid: gridKey, found: {} }
  const todo = squares.filter((i) => !(i in done.found))
  cache[place.name] = done
  if (todo.length) console.log(`${place.name}: checking ${todo.length} of ${squares.length} squares…`)
  for (let i = 0; i < todo.length; i += AT_ONCE) {
    const batch = todo.slice(i, i + AT_ONCE)
    let results
    try {
      results = await Promise.all(batch.map((cell) => hasPhotos(cellBox(grid, Math.floor(cell / grid.cols), cell % grid.cols))))
    } catch (error) {
      writeFileSync(CACHE, JSON.stringify(cache))
      if (!(error instanceof Stop)) throw error
      console.error(`\n${error.message}\nProgress is saved: run the same command again later to carry on.`)
      process.exit(1)
    }
    batch.forEach((cell, j) => (done.found[cell] = results[j] ? 1 : 0))
    // Saved and reported every 200 squares, so a big country shows it's moving and a stop loses little.
    if ((i / AT_ONCE) % 25 === 24) {
      writeFileSync(CACHE, JSON.stringify(cache))
      console.log(`  ${place.name}: ${i + batch.length} of ${todo.length}`)
    }
  }
  writeFileSync(CACHE, JSON.stringify(cache))
  const withPhotos = squares.filter((i) => done.found[i])
  countries[place.name] = encodeCells(grid, withPhotos)
  console.log(`${place.name}: photos in ${withPhotos.length} of ${squares.length} squares`)
}

if (dryRun) {
  console.log(`${places.length} countries, ${total} squares: that many metadata requests.`)
} else {
  if (unanswered) console.log(`${unanswered} squares only ever got UNKNOWN_ERROR from Google, so count as having no photos.`)
  writeFileSync(OUT, JSON.stringify({ built: new Date().toISOString().slice(0, 10), countries }))
  console.log(`Wrote ${OUT.pathname ?? OUT}`)
}
