import { serve } from './serve.mjs'
serve()
const { loadPickArea, searchRadiusM } = await import('../src/lib/pickAreas.js')
const area = await loadPickArea('world', 'move')
for (const n of process.argv.slice(2)) {
  const p = area.places.find((x) => x.name === n)
  console.log(n, 'area', p.area.toFixed(1), 'radius m', searchRadiusM(p), 'parts', p.parts.map((x) => JSON.stringify(x.rings[0])), 'cells', JSON.stringify(p.cells ?? null))
}
