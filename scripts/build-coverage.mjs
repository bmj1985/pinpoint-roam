// Builds the coverage map Move around rounds draw their random points from:
// public/geo/coverage.json, which squares of each Street View country have
// Google's own photos (see src/lib/coverage.js). Run it again now and then,
// as Google adds coverage.
//
// It asks Google's Street View metadata service about each of some 56,000
// squares: once for most, up to 17 times in busy places. Google doesn't charge for metadata requests or count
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
const AT_ONCE = 12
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

/**
 * Asks Google for its nearest outdoor photo within `radius` metres of a
 * point: 'yes' (one of Google's own), 'theirs' (the nearest is someone's
 * own 360° photo, which may hide Google's further off), 'none', or 'unknown'
 * when Google only answers UNKNOWN_ERROR, as it does for big circles over
 * busy places.
 */
async function ask(point, radius) {
  const url = `${ENDPOINT}?` +
    new URLSearchParams({ location: `${point.lat},${point.lng}`, radius, source: 'outdoor', key })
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
      if (data.status !== 'OK' || metresBetween(point, data.location) > radius * 1.2) return 'none'
      return /google/i.test(data.copyright ?? '') ? 'yes' : 'theirs'
    }
    status = data.status
    last = `${data.status} ${data.error_message ?? ''}`.trim()
    if (data.status === 'REQUEST_DENIED' || data.status === 'INVALID_REQUEST') throw new Stop(`Google refused the request: ${last}`)
    if (data.status === 'UNKNOWN_ERROR' && attempt >= 1) return 'unknown'
    if (data.status !== 'UNKNOWN_ERROR' && ++refusalsInARow >= 40) throw new Stop(`Google keeps refusing requests: ${last}`)
  }
  if (status === 'UNKNOWN_ERROR') return 'unknown'
  throw new Stop(`No answer for one square after 6 tries: ${last}`)
}

const SMALL_M = 500
const wrap = (lng) => (lng > 180 ? lng - 360 : lng)

/**
 * Whether Google has one of its own outdoor photos within reach of a
 * square's centre. One question for the whole square settles most: nothing
 * there, or Google's own. Google can only say which photo is nearest, and in
 * busy places that is often someone's own 360° photo, or the question is too
 * big to answer; then 16 points across the square are asked with smaller
 * circles that still cover it, until one finds Google's own.
 */
async function hasPhotos([s, w, n, e]) {
  const centre = { lat: (s + n) / 2, lng: wrap((w + e) / 2) }
  const radius = Math.ceil(metresBetween({ lat: s, lng: w }, { lat: n, lng: e }) / 2)
  const whole = await ask(centre, radius)
  if (whole !== 'theirs' && whole !== 'unknown') return whole === 'yes'
  let unsure = whole === 'unknown'
  const part = Math.ceil(radius / 4)
  for (let i = 0; i < 16; i++) {
    const point = { lat: s + ((Math.floor(i / 4) + 0.5) / 4) * (n - s), lng: wrap(w + (((i % 4) + 0.5) / 4) * (e - w)) }
    let answer = await ask(point, part)
    if (answer === 'unknown' && part > SMALL_M) answer = await ask(point, SMALL_M)
    if (answer === 'yes') return true
    if (answer === 'unknown') unsure = true
  }
  if (unsure) unanswered++ // never a clear answer: counts as having no photos
  return false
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
  // Runs before version 3 missed busy places, where people's own photos or Google's errors hid
  // Google's: their "no"s are asked again.
  const todo = squares.filter((i) => !(i in done.found) || (done.v !== 3 && !done.found[i]))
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
  done.v = 3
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
