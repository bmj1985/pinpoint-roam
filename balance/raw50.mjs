import fs from 'node:fs'
import { feature } from 'topojson-client'
import { makePlace, contains } from '../src/lib/pickAreas.js'
const topo = JSON.parse(fs.readFileSync('node_modules/world-atlas/countries-50m.json'))
const fc = feature(topo, topo.objects.countries).features.filter((f) => f.geometry)
const raw = Object.fromEntries(fc.map((f) => [f.properties.name, makePlace(f.properties.name, f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)]))
const d = JSON.parse(fs.readFileSync(process.argv[2]))
const foreign = { Monaco: /Provence|La Turbie|Beausoleil|Peille|Èze/, Laos: /Uttaradit|Bueng Kan|Nakhon|Chiang|Ubon|Loei|Nong Khai/, Liechtenstein: /St\. Gallen|Wartau|Buchs|Sevelen/, Andorra: /Catalonia/, Poland: /Žilina/, Austria: /Bohemian/, 'Bosnia and Herz.': /County$/, Latvia: /Šiauliai/, Palestine: /Jerusalem District/, France: /Wallonia/ }
let spill = 0, caught = 0, good = 0, wrongReject = 0
for (const r of d.results) {
  const re = foreign[r.final]; const isSpill = re && re.test(r.desc || '')
  const inRaw = contains(raw[r.final], r)
  if (isSpill) { spill++; if (!inRaw) caught++; else console.log('missed', r.final, r.desc, r.lat, r.lng) }
  else { good++; if (!inRaw) wrongReject++ }
}
console.log({ spill, caught, good, outsideRawButFine: wrongReject })
console.log('Monaco raw area', raw.Monaco.area.toFixed(2), 'points', raw.Monaco.parts[0].rings[0].length)
