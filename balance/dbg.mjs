import { serve } from './serve.mjs'
serve()
const { loadPickArea, prepareBorders, within, randomPointInPlace } = await import('../src/lib/pickAreas.js')
const area = await loadPickArea('europe', 'move')
const monaco = area.places.find((p) => p.name === 'Monaco')
const pt = { lat: 43.7566, lng: 7.3989 }
await prepareBorders(area, monaco, pt)
console.log('has', area.borders?.has('Monaco'), 'tiles', [...(area.borders?.tiles.keys() ?? [])], 'within', within(area, monaco, pt))
let ok = 0; for (let i = 0; i < 200; i++) { const p = randomPointInPlace(monaco); await prepareBorders(area, monaco, p); if (within(area, monaco, p)) ok++ }
console.log('share of coarse-Monaco points inside exact Monaco', ok / 200)
