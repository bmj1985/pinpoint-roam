// How many of the test's spill rounds the area's border check now rejects, and how many good rounds it wrongly rejects.
import fs from 'node:fs'
import { serve } from './serve.mjs'
serve()
const { loadPickArea, belongsTo, onLandOf, prepareBorders } = await import('../src/lib/pickAreas.js')
const d = JSON.parse(fs.readFileSync(process.argv[2]))
const area = await loadPickArea('world', d.movement)
const foreign = { Monaco: /Provence|La Turbie|Beausoleil|Peille|Èze/, Laos: /Uttaradit|Bueng Kan|Nakhon|Chiang|Ubon|Loei|Nong Khai/, Liechtenstein: /St\. Gallen|Wartau|Buchs|Sevelen/, Andorra: /Catalonia/, Poland: /Žilina/, Austria: /Bohemian/, 'Bosnia and Herz.': /County$/, Latvia: /Šiauliai/, Palestine: /Jerusalem District/, France: /Wallonia/ }
const by = {}; let wrong = 0
for (const r of d.results) {
  const place = area.places.find((p) => p.name === r.final); if (!place) continue
  await prepareBorders(area, place, r); const ok = (d.movement === 'none' ? onLandOf : belongsTo)(area, place, r)
  const re = foreign[r.final]; const spill = re && re.test(r.desc || '')
  if (spill) { by[r.final] ??= [0, 0]; by[r.final][0]++; if (!ok) by[r.final][1]++ }
  else if (!ok) { wrong++; console.log('now rejected:', r.final, r.desc) }
}
console.log('spill [found, now rejected]', by, 'good rounds now rejected', wrong)
