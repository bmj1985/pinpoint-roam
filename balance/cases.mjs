import { serve } from './serve.mjs'
serve()
const { loadPickArea, belongsTo, onLandOf, prepareBorders } = await import('../src/lib/pickAreas.js')
for (const m of ['move', 'none']) {
  const area = await loadPickArea('world', m)
  for (const [name, lat, lng, label] of [['Hong Kong', 22.3, 114.17, 'Kowloon'], ['China', 22.3, 114.17, 'Kowloon'], ['Macao', 22.19, 113.54, 'Macau'], ['China', 22.19, 113.54, 'Macau'], ['N. Cyprus', 35.34, 33.32, 'Kyrenia'], ['Cyprus', 35.34, 33.32, 'Kyrenia'], ['Palestine', 31.90, 35.20, 'Ramallah'], ['Israel', 31.90, 35.20, 'Ramallah'], ['Israel', 32.08, 34.78, 'Tel Aviv'], ['Somaliland', 9.56, 44.06, 'Hargeisa'], ['Sint Maarten', 18.03, -63.05, 'Philipsburg'], ['Kosovo', 42.66, 21.16, 'Pristina'], ['Serbia', 42.66, 21.16, 'Pristina'], ['Ukraine', 44.95, 34.10, 'Simferopol'], ['Russia', 44.95, 34.10, 'Simferopol'], ['Morocco', 27.15, -13.2, 'Laayoune'], ['India', 34.08, 74.8, 'Srinagar'], ['Israel', 33.0, 35.75, 'Golan']]) {
    const place = area.places.find((p) => p.name === name)
    if (!place) continue
    await prepareBorders(area, place, { lat, lng })
    console.log(m, name, label, (m === 'none' ? onLandOf : belongsTo)(area, place, { lat, lng }))
  }
}
