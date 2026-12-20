import fs from 'node:fs'
import { makePlace, contains, decodeScaledRing } from '../src/lib/pickAreas.js'
const b = JSON.parse(fs.readFileSync('public/geo/borders.json'))
const fine = Object.fromEntries(b.shapes.map(({ name, polygons }) => [name, makePlace(name, polygons.map((p) => p.map((r) => decodeScaledRing(r, b.scale))))]))
const pts = [['Monaco', 43.7453, 7.3938], ['Monaco', 43.7508, 7.4254], ['Laos', 18.4427, 103.4165], ['Liechtenstein', 47.1178, 9.5129], ['Switzerland', 47.1178, 9.5129], ['Monaco', 43.7397, 7.4270]]
for (const [n, lat, lng] of pts) console.log(n, lat, lng, 'fine has', !!fine[n], contains(fine[n] ?? { parts: [] }, { lat, lng }), 'others:', Object.values(fine).filter((p) => contains(p, { lat, lng })).map((p) => p.name).join(','))
console.log('Monaco ring', fine.Monaco?.parts.map((p) => p.rings[0]))
