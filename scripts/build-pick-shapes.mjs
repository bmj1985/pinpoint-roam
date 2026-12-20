// Builds the country outlines the game picks locations from:
// public/geo/countries.json, from Natural Earth's 1:50m shapes (world-atlas),
// simplified to within about 2 km and rounded to 0.01° to keep the file small
// (see the note in build() for how rings are stored).
// pick-shape-overrides.json replaces the 1:50m shape of a place that is
// badly off in it, as [[[lng, lat], ...]] rings, and is not simplified:
// Macao, from Natural Earth's 1:10m shapes (the 1:50m one sits over Zhuhai).
//   node scripts/build-pick-shapes.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { feature } from 'topojson-client'

const round = (v) => Math.round(v * 100) / 100
const TOLERANCE = 0.02 // degrees

/** Douglas-Peucker simplification of an open run of points. */
function simplify(points) {
  if (points.length < 3) return points
  const [ax, ay] = points[0]
  const [bx, by] = points[points.length - 1]
  const dx = bx - ax, dy = by - ay
  const len = Math.hypot(dx, dy)
  let worst = 0, index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i]
    const d = len ? Math.abs(dy * px - dx * py + bx * ay - by * ax) / len : Math.hypot(px - ax, py - ay)
    if (d > worst) { worst = d; index = i }
  }
  if (worst <= TOLERANCE) return [points[0], points[points.length - 1]]
  return [...simplify(points.slice(0, index + 1)).slice(0, -1), ...simplify(points.slice(index))]
}

/** A closed ring, simplified in two halves so its ends stay put. */
function simplifyRing(ring) {
  const mid = Math.floor(ring.length / 2)
  return [...simplify(ring.slice(0, mid + 1)).slice(0, -1), ...simplify(ring.slice(mid))]
}

const OVERRIDES = JSON.parse(readFileSync(new URL('./pick-shape-overrides.json', import.meta.url), 'utf8'))

/** Rounded rings without repeated points; rings that collapse are dropped. */
function polygons(geometry, simplified = true) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return polys
    .map((rings) =>
      rings
        .map((ring) => {
          const out = []
          for (const [x, y] of ring) {
            const p = [round(x), round(y)]
            const last = out[out.length - 1]
            if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p)
          }
          // Rings that cross the antimeridian (Russia's far east, Fiji) jump
          // from 180° to -180°: shift their western points past 180° instead.
          if (out.some((p, i) => i && Math.abs(p[0] - out[i - 1][0]) > 180))
            for (const p of out) if (p[0] < 0) p[0] += 360
          return out.length >= 4 && simplified ? simplifyRing(out) : out
        })
        .filter((ring) => ring.length >= 4),
    )
    .filter((rings) => rings.length && rings[0].length >= 4)
}

function build(topoPath, objectName, outPath) {
  const topo = JSON.parse(readFileSync(topoPath, 'utf8'))
  const shapes = feature(topo, topo.objects[objectName])
    .features.filter((f) => f.geometry && f.properties.name !== 'Antarctica')
    .map((f) => {
      const { name } = f.properties
      if (OVERRIDES[name]) return { name, polygons: polygons({ type: 'MultiPolygon', coordinates: OVERRIDES[name] }, false) }
      return { name, polygons: polygons(f.geometry) }
    })
    .filter((s) => s.polygons.length)
    // Each ring is stored as whole hundredths of a degree: the first point,
    // then the steps between points ([x0, y0, dx1, dy1, ...]).
    .map((s) => ({
      name: s.name,
      polygons: s.polygons.map((rings) =>
        rings.map((ring) =>
          ring.flatMap(([x, y], i) =>
            i ? [Math.round((x - ring[i - 1][0]) * 100), Math.round((y - ring[i - 1][1]) * 100)] : [Math.round(x * 100), Math.round(y * 100)],
          ),
        ),
      ),
    }))
  writeFileSync(outPath, JSON.stringify(shapes))
  console.log(`${outPath}: ${shapes.length} shapes`)
}

mkdirSync('public/geo', { recursive: true })
build('node_modules/world-atlas/countries-50m.json', 'countries', 'public/geo/countries.json')
// US states (us-atlas, a dev dependency).
if (existsSync('node_modules/us-atlas/states-10m.json'))
  build('node_modules/us-atlas/states-10m.json', 'states', 'public/geo/us-states.json')
