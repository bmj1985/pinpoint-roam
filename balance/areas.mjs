import fs from 'node:fs'
import { makePlace, decodeRing } from '../src/lib/pickAreas.js'
const shapes = JSON.parse(fs.readFileSync(new URL('../public/geo/countries.json', import.meta.url)))
for (const n of ['Monaco', 'Macao', 'Liechtenstein', 'San Marino', 'Andorra', 'Laos']) {
  const s = shapes.find((x) => x.name === n); const p = makePlace(n, s.polygons.map((q) => q.map(decodeRing)))
  console.log(n, 'area km2', p.area.toFixed(1), 'parts', p.parts.length, 'points', p.parts.map((x) => x.rings[0].length).join(','), 'box', p.parts[0].box)
}
