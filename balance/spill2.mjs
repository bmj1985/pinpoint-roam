// For a results file: rounds whose spot is inside another country by the exact borders.
import fs from 'node:fs'
import { serve } from './serve.mjs'
serve()
const { loadPickArea, belongsTo, onLandOf, prepareBorders } = await import('../src/lib/pickAreas.js')
const d = JSON.parse(fs.readFileSync(process.argv[2]))
const area = await loadPickArea('world', d.movement)
const bad = {}
for (const r of d.results.filter((r) => r.final)) {
  const place = area.places.find((p) => p.name === r.final)
  await prepareBorders(area, place, r)
  if (!(d.movement === 'none' ? onLandOf : belongsTo)(area, place, r)) (bad[r.final] ??= []).push(r.desc)
}
console.log('rounds failing the new check:', Object.values(bad).flat().length, JSON.stringify(bad))
