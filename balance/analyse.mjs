import fs from 'node:fs'
import { makePlace, contains, decodeRing } from '../src/lib/pickAreas.js'
const file = process.argv[2]
const d = JSON.parse(fs.readFileSync(file))
const shapes = JSON.parse(fs.readFileSync(new URL('../public/geo/countries.json', import.meta.url)))
const all = shapes.map(({ name, polygons }) => makePlace(name, polygons.map((p) => p.map(decodeRing))))
const R = d.results, N = d.places.length, ok = R.filter((r) => r.final)
const exp = ok.length / N
const count = Object.fromEntries(d.places.map((p) => [p, 0]))
const firstPick = Object.fromEntries(d.places.map((p) => [p, 0]))
const abandoned = Object.fromEntries(d.places.map((p) => [p, 0]))
for (const r of R) { firstPick[r.picked[0]]++; r.picked.slice(0, r.final ? -1 : undefined).forEach((p) => abandoned[p]++) ; if (r.final) count[r.final]++ }
// Which country is the spot really in (by the shapes, ~1 km simplified)?
const where = (pt) => all.filter((c) => contains(c, pt)).map((c) => c.name)
const KM = 1 / 111
const near = (pt, km) => { const s = new Set(); for (let a = 0; a < 16; a++) { const t = (a / 16) * 2 * Math.PI; const q = { lat: pt.lat + Math.sin(t) * km * KM, lng: pt.lng + Math.cos(t) * km * KM / Math.cos(pt.lat * Math.PI / 180) }; where(q).forEach((n) => s.add(n)) } return s }
let outside = [], borderish = []
for (const r of ok) {
  const w = where(r)
  if (!w.includes(r.final)) outside.push({ final: r.final, inShape: w[0] ?? 'sea/none', desc: r.desc, lat: r.lat.toFixed(4), lng: r.lng.toFixed(4) })
  else { const n = near(r, 2); n.delete(r.final); if (n.size) borderish.push({ final: r.final, near: [...n].join('/'), desc: r.desc }) }
}
const chi = d.places.reduce((s, p) => s + (count[p] - exp) ** 2 / exp, 0)
const rows = d.places.map((p) => ({ p, n: count[p], ratio: +(count[p] / exp).toFixed(2), first: firstPick[p], abandoned: abandoned[p] })).sort((a, b) => b.n - a.n)
console.log(JSON.stringify({ movement: d.movement, rounds: R.length, failed: R.length - ok.length, errors: R.filter((r) => r.error).length, places: N, expectedEach: +exp.toFixed(1), chi2: +chi.toFixed(0), df: N - 1, switchedRounds: R.filter((r) => r.picked.length > 1).length, calls: d.calls, outsideCount: outside.length, borderCount: borderish.length }))
console.log('TOP'); rows.slice(0, 15).forEach((r) => console.log(r.p, r.n, r.ratio, 'first', r.first, 'abandoned', r.abandoned))
console.log('BOTTOM'); rows.slice(-25).forEach((r) => console.log(r.p, r.n, r.ratio, 'first', r.first, 'abandoned', r.abandoned))
console.log('OUTSIDE', JSON.stringify(outside.slice(0, 40), null, 0))
console.log('BORDER<2km', JSON.stringify(borderish.slice(0, 30)))
fs.writeFileSync(file.replace('.json', '-rows.json'), JSON.stringify({ rows, outside, borderish, exp }))
