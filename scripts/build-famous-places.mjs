// Builds src/lib/famousPlaces.json, the places "Famous places" games use,
// from the hand-kept list in src/lib/famousLandmarks.json (see
// src/lib/famousViews.js for what each landmark can say).
//
// For each landmark it asks Google for Street View photos at many points
// around it, keeps only Google's own (not people's uploads), takes the best
// (see chooseView) and faces it at the landmark. The lookups are free.
//
// Two ways to ask Google:
//   With the game's dev server running on localhost:5173 (the app's own key
//   only works there), the default: a hidden browser opens the game and asks
//   Google's Street View service for Google's own photos only.
//     node scripts/build-famous-places.mjs
//   Or with a key that allows the Street View Static API, using Google's
//   free metadata service (no browser needed):
//     STREET_VIEW_KEY=... node scripts/build-famous-places.mjs
//
// Only landmarks that are new, or whose position, `min`, `view` or `target`
// changed, are looked up; names and pitch are copied straight over, and
// landmarks taken off the list are dropped. Pass --all to check every one
// again (Google's photos change now and then), or --only id,id to check those.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { contains, decodeRing, makePlace } from '../src/lib/pickAreas.js'
import { chooseView, SEARCH_RADIUS, toPlace, viewPoints } from '../src/lib/famousViews.js'

const root = new URL('../', import.meta.url)
const SOURCE = new URL('src/lib/famousLandmarks.json', root)
const OUT = new URL('src/lib/famousPlaces.json', root)
const DEV_SERVER = process.env.DEV_SERVER ?? 'http://localhost:5173'
const METADATA = 'https://maps.googleapis.com/maps/api/streetview/metadata'
const key = process.env.STREET_VIEW_KEY

const args = process.argv.slice(2)
const all = args.includes('--all')
const onlyAt = args.indexOf('--only')
const only = onlyAt >= 0 ? new Set(args[onlyAt + 1]?.split(',')) : null

const landmarks = JSON.parse(readFileSync(SOURCE, 'utf8'))
const before = new Map((existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : []).map((p) => [p.id, p]))
/** What decides where a landmark's photo is: change any of it, and it's looked up again. */
const spotKey = (l) => JSON.stringify([l.lat, l.lng, l.min ?? null, l.view ?? null, l.target ?? null])

/** Asks Google through the game page in a hidden browser: Google's own photos only. */
async function browserAsker() {
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch({ channel: 'chrome' }) // the same Chrome the browser tests use
  const page = await browser.newPage()
  await page.goto(`${DEV_SERVER}/single`)
  await page.waitForFunction(() => window.google?.maps?.importLibrary, null, { timeout: 30_000 }).catch(() => {
    throw new Error(`The game at ${DEV_SERVER} didn't load Google Maps. Is the dev server running there?`)
  })
  return {
    ask: (points) =>
      page.evaluate(async ({ points, radius }) => {
        const { StreetViewService, StreetViewSource, StreetViewPreference } = await google.maps.importLibrary('streetView')
        const service = new StreetViewService()
        return Promise.all(points.map(async (location) => {
          try {
            const { data } = await service.getPanorama({
              location, radius, sources: [StreetViewSource.GOOGLE], preference: StreetViewPreference.NEAREST,
            })
            const at = data.location.latLng
            return { pano: data.location.pano, lat: at.lat(), lng: at.lng(), google: /google/i.test(data.copyright ?? '') }
          } catch {
            return null
          }
        }))
      }, { points, radius: SEARCH_RADIUS }),
    close: () => browser.close(),
  }
}

/** Asks Google's free metadata service: the nearest outdoor photo, Google's or not. */
function metadataAsker() {
  const one = async ({ lat, lng }) => {
    const url = `${METADATA}?location=${lat},${lng}&radius=${SEARCH_RADIUS}&source=outdoor&key=${key}`
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(url).catch(() => null)
      const body = res?.ok ? await res.json() : null
      if (body?.status === 'OK')
        return { pano: body.pano_id, lat: body.location.lat, lng: body.location.lng, google: /google/i.test(body.copyright ?? '') }
      if (body?.status === 'ZERO_RESULTS') return null
      if (body?.status === 'REQUEST_DENIED') throw new Error(`Google refused the key: ${body.error_message ?? ''}`)
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
    }
    return null
  }
  return { ask: (points) => Promise.all(points.map(one)), close: async () => {} }
}

const todo = landmarks.filter((l) =>
  only ? only.has(l.id) : all || !before.has(l.id) || before.get(l.id).spot !== spotKey(l))
console.log(`${landmarks.length} landmarks, ${todo.length} to look up${key ? ' (metadata service)' : ` (through ${DEV_SERVER})`}.`)

const asker = todo.length ? await (key ? metadataAsker() : browserAsker()) : null
const found = new Map()
const missing = []
try {
  for (const [i, landmark] of todo.entries()) {
    const panos = (await asker.ask(viewPoints(landmark))).filter(Boolean)
    const spot = chooseView(landmark, panos)
    if (spot) found.set(landmark.id, spot)
    else missing.push(landmark)
    console.log(`${String(i + 1).padStart(3)}/${todo.length} ${spot ? 'ok  ' : 'NONE'} ${landmark.name}`)
  }
} finally {
  await asker?.close()
}

// The country each is in, by its name in the outlines, and its size, which decide how often it comes up (see
// pickFamous). A landmark's own `country` comes first: the outlines have China over Macao's coast.
const countries = JSON.parse(readFileSync(new URL('public/geo/countries.json', root), 'utf8'))
  .map((s) => makePlace(s.name, s.polygons.map((p) => p.map(decodeRing))))
function countryOf({ id, country, lat, lng }) {
  // The outlines are rough: a spot on the coast can be a little off them.
  const near = [0, 1, 2, 5].flatMap((km) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const [north, east] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)].map((x) => (x * km) / 111)
    return { lat: lat + north, lng: lng + east / Math.cos((lat * Math.PI) / 180) }
  }))
  const found = countries.find((c) => c.name === country)
    ?? near.map((point) => countries.find((c) => contains(c, point))).find(Boolean)
  if (!found) throw new Error(`No country found for ${id}: give it a "country" as the outlines name it.`)
  return { in: found.name, km2: Math.round(found.area) }
}

const places = []
for (const landmark of landmarks) {
  const spot = found.get(landmark.id)
  const old = before.get(landmark.id)
  if (spot) {
    const place = toPlace(landmark, spot)
    places.push({ ...place, ...countryOf(place), spot: spotKey(landmark) })
  } else if (old && !todo.includes(landmark)) {
    // Not looked up: keep the photo, with the names and pitch as the list has them now.
    const facing = toPlace(landmark, { pano: old.panoId, lat: old.lat, lng: old.lng })
    places.push({ ...facing, ...countryOf(facing), spot: old.spot })
  }
}
writeFileSync(OUT, `[\n${places.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`)
console.log(`Wrote ${places.length} places to src/lib/famousPlaces.json.`)
if (missing.length) {
  console.log(`\nNo Google photo found for ${missing.length}: try a bigger or smaller "min", or a "view" spot to stand on.`)
  for (const l of missing) console.log(`  ${l.id}`)
}
