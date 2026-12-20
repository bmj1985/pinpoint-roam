// Builds public/geo/borders/: exact country borders, for checking which
// country a photo is in. countries.json (Natural Earth 1:50m, rounded to
// 0.01°) is fine for drawing random points, but too rough at land borders: a
// 2,000-round test put most Monaco rounds in France and most Laos rounds
// across the Mekong in Thailand.
//
// Source: geoBoundaries CGAZ ADM0 (www.geoboundaries.org, CC BY 4.0), whose
// neighbours share their border lines exactly. Only land masses with a land
// border are kept (islands don't need it); land borders are simplified to
// within BORDER_TOLERANCE and coasts roughly, points are rounded to 0.0001°,
// and everything is cut into TILE-degree tiles (index.json lists them), so a
// photo near a border fetches only its own tile (40 KB gzipped at most).
// Countries take their Natural Earth names from cgaz-names.json; places CGAZ
// lacks come from pick-shape-overrides.json.
//   curl -LO https://github.com/wmgeolab/geoBoundaries/raw/main/releaseData/CGAZ/geoBoundariesCGAZ_ADM0.zip
//   unzip geoBoundariesCGAZ_ADM0.zip -d cgaz
//   node scripts/build-borders.mjs cgaz
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { STREET_VIEW_COUNTRIES } from '../src/lib/streetViewCountries.js'
import { NO_MOVE_EXTRAS } from '../src/lib/noMoveCountries.js'

const SCALE = 10_000 // whole ten-thousandths of a degree
const TILE = 5 // degrees a side
const BORDER_TOLERANCE = 0.0005 // degrees (about 50 m), along land borders
const COAST_TOLERANCE = 0.01 // degrees: rougher along coasts, as a photo off every outline still counts
const dir = process.argv[2]
if (!dir) {
  console.error('Pass the folder with geoBoundariesCGAZ_ADM0.shp and .dbf.')
  process.exit(1)
}

/** The shapeGroup (ISO code) of each record in a dBASE file. */
function readCodes(buf) {
  const count = buf.readUInt32LE(4), headerLen = buf.readUInt16LE(8), recordLen = buf.readUInt16LE(10)
  const fields = []
  let offset = 1
  for (let p = 32; buf[p] !== 0x0d; p += 32) {
    const name = buf.toString('latin1', p, p + 11).replace(/\0.*$/, '')
    fields.push({ name, offset, length: buf[p + 16] })
    offset += buf[p + 16]
  }
  const field = fields.find((f) => f.name === 'shapeGroup')
  return Array.from({ length: count }, (_, i) => {
    const start = headerLen + i * recordLen + field.offset
    return buf.toString('utf8', start, start + field.length).replace(/[\s\0]+$/, '')
  })
}

/** Every record's rings ([[x, y], ...]) from a polygon shapefile. */
function readRings(buf) {
  const records = []
  for (let p = 100; p < buf.length; ) {
    const length = buf.readInt32BE(p + 4) * 2
    const c = p + 8
    const rings = []
    if (buf.readInt32LE(c) === 5) {
      const numParts = buf.readInt32LE(c + 36), numPoints = buf.readInt32LE(c + 40)
      const starts = Array.from({ length: numParts }, (_, i) => buf.readInt32LE(c + 44 + i * 4))
      const pts = c + 44 + numParts * 4
      starts.forEach((start, i) => {
        const end = i + 1 < numParts ? starts[i + 1] : numPoints
        const ring = []
        for (let k = start; k < end; k++) ring.push([buf.readDoubleLE(pts + k * 16), buf.readDoubleLE(pts + k * 16 + 8)])
        rings.push(ring)
      })
    }
    records.push(rings)
    p = c + length
  }
  return records
}

// Shapefile outlines run clockwise, holes anticlockwise.
const signedArea = (ring) => ring.reduce((s, [x1, y1], i) => { const [x2, y2] = ring[(i + 1) % ring.length]; return s + x1 * y2 - x2 * y1 }, 0) / 2
function inRing(ring, [x, y]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Douglas-Peucker simplification of an open run of points. */
function simplify(points, TOLERANCE) {
  if (points.length < 3) return points
  const [ax, ay] = points[0], [bx, by] = points[points.length - 1]
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy)
  let worst = 0, index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i]
    const d = len ? Math.abs(dy * px - dx * py + bx * ay - by * ax) / len : Math.hypot(px - ax, py - ay)
    if (d > worst) { worst = d; index = i }
  }
  if (worst <= TOLERANCE) return [points[0], points[points.length - 1]]
  return [...simplify(points.slice(0, index + 1), TOLERANCE).slice(0, -1), ...simplify(points.slice(index), TOLERANCE)]
}

const NAMES = JSON.parse(readFileSync(new URL('./cgaz-names.json', import.meta.url), 'utf8'))
const inPlay = new Set([...STREET_VIEW_COUNTRIES, ...Object.values(NO_MOVE_EXTRAS).flat()])

const names = readCodes(readFileSync(join(dir, 'geoBoundariesCGAZ_ADM0.dbf'))).map((code) => NAMES[code] ?? null)
const records = readRings(readFileSync(join(dir, 'geoBoundariesCGAZ_ADM0.shp')))

// Points two or more countries share are on a land border.
const key = ([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`
const owners = new Map()
records.forEach((rings, i) => { for (const ring of rings) for (const pt of ring) { const k = key(pt); const s = owners.get(k) ?? new Set(); s.add(i); owners.set(k, s) } })
// Only borders with a country in play on one side or the other need to be fine.
const shared = (pt) => { const o = owners.get(key(pt)); return o.size > 1 && [...o].some((i) => inPlay.has(names[i])) }
const onBorder = (ring) => ring.some(shared)

/**
 * A closed ring, simplified finely along land borders and roughly along
 * coasts: it is cut into runs at every change between the two, and at its
 * middle so its ends stay put.
 */
function simplifyRing(ring) {
  const cuts = new Set([0, Math.floor(ring.length / 2), ring.length - 1])
  for (let k = 1; k < ring.length; k++) if (shared(ring[k]) !== shared(ring[k - 1])) cuts.add(k - 1).add(k)
  const at = [...cuts].sort((a, b) => a - b)
  const out = []
  for (let c = 0; c + 1 < at.length; c++) {
    const run = ring.slice(at[c], at[c + 1] + 1)
    const fine = run.some(shared)
    out.push(...simplify(run, fine ? BORDER_TOLERANCE : COAST_TOLERANCE).slice(0, -1))
  }
  out.push(ring[ring.length - 1])
  return out
}

// Each country's land masses with a land border, simplified, in whole 1/SCALE degrees.
const byName = new Map()
records.forEach((rings, i) => {
  if (!names[i]) return // disputed areas no country in countries.json has: off every border
  // Group each hole with the outline around it; keep land masses with a land border.
  const polygons = rings.filter((r) => signedArea(r) < 0).map((outline) => [outline])
  for (const hole of rings.filter((r) => signedArea(r) > 0)) polygons.find(([o]) => inRing(o, hole[0]))?.push(hole)
  const kept = polygons.filter(([outline]) => onBorder(outline))
  const rounded = kept
    .map((rings) => rings.map((ring) => simplifyRing(ring).map(([x, y]) => [Math.round(x * SCALE), Math.round(y * SCALE)])))
    .map((rings) => rings.map(dedupe).filter((r) => r.length >= 4))
    .filter((rings) => rings.length)
  if (rounded.length) byName.set(names[i], [...(byName.get(names[i]) ?? []), ...rounded])
})

// Places geoBoundaries has no shape for of their own, from the pick outlines'
// overrides (Macao, which CGAZ counts as part of China).
const OVERRIDES = JSON.parse(readFileSync(new URL('./pick-shape-overrides.json', import.meta.url), 'utf8'))
for (const [name, polygons] of Object.entries(OVERRIDES))
  byName.set(name, polygons.map((rings) => rings.map((ring) => dedupe(ring.map(([x, y]) => [Math.round(x * SCALE), Math.round(y * SCALE)])))))

function dedupe(ring) {
  const out = []
  for (const p of ring) { const last = out[out.length - 1]; if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p) }
  return out
}

/** Sutherland-Hodgman clip of a ring to a box [s, w, n, e], in the ring's own units. */
function clip(ring, [s, w, n, e]) {
  const edges = [
    [(p) => p[0] >= w, (a, b) => [w, Math.round(a[1] + ((b[1] - a[1]) * (w - a[0])) / (b[0] - a[0]))]],
    [(p) => p[0] <= e, (a, b) => [e, Math.round(a[1] + ((b[1] - a[1]) * (e - a[0])) / (b[0] - a[0]))]],
    [(p) => p[1] >= s, (a, b) => [Math.round(a[0] + ((b[0] - a[0]) * (s - a[1])) / (b[1] - a[1])), s]],
    [(p) => p[1] <= n, (a, b) => [Math.round(a[0] + ((b[0] - a[0]) * (n - a[1])) / (b[1] - a[1])), n]],
  ]
  let out = ring
  for (const [inside, cross] of edges) {
    const input = out
    out = []
    for (let k = 0; k < input.length; k++) {
      const cur = input[k], prev = input[(k + input.length - 1) % input.length]
      if (inside(cur)) { if (!inside(prev)) out.push(cross(prev, cur)); out.push(cur) } else if (inside(prev)) out.push(cross(prev, cur))
    }
    if (out.length < 3) return null
  }
  return dedupe(out)
}

const encode = (ring) => ring.flatMap(([x, y], k) => (k ? [x - ring[k - 1][0], y - ring[k - 1][1]] : [x, y]))

// Tiles of TILE degrees, each with every country's borders inside it, so a
// photo near a border fetches only the tile it is in (and maybe a neighbour).
const OUT = 'public/geo/borders'
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const tiles = new Map()
for (const [name, polygons] of byName) {
  for (const rings of polygons) {
    let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity
    for (const [x, y] of rings[0]) { s = Math.min(s, y); n = Math.max(n, y); w = Math.min(w, x); e = Math.max(e, x) }
    for (let ty = Math.floor(s / SCALE / TILE); ty <= Math.floor(n / SCALE / TILE); ty++) {
      for (let tx = Math.floor(w / SCALE / TILE); tx <= Math.floor(e / SCALE / TILE); tx++) {
        const box = [ty * TILE * SCALE, tx * TILE * SCALE, (ty + 1) * TILE * SCALE, (tx + 1) * TILE * SCALE]
        const outline = clip(rings[0], box)
        if (!outline || outline.length < 4) continue
        const clipped = [outline, ...rings.slice(1).map((h) => clip(h, box)).filter((h) => h && h.length >= 4)]
        const key = `t${ty * TILE}_${tx * TILE}`
        const tile = tiles.get(key) ?? {}
        ;(tile[name] ??= []).push(clipped.map(encode))
        tiles.set(key, tile)
      }
    }
  }
}
for (const [key, tile] of tiles) writeFileSync(`${OUT}/${key}.json`, JSON.stringify(tile))
writeFileSync(`${OUT}/index.json`, JSON.stringify({ scale: SCALE, tile: TILE, countries: [...byName.keys()].sort(), tiles: [...tiles.keys()].sort() }))
console.log(`${OUT}: ${byName.size} countries in ${tiles.size} tiles`)
