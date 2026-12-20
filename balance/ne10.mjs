import fs from 'node:fs'
import { readDbf } from './dbf.mjs'
const dir = '/private/tmp/claude-501/s/849962816376/scratchpad/ne10m/unz/'
const names = readDbf(dir + 'ne_10m_admin_0_countries.dbf').map((r) => r.NAME)
const buf = fs.readFileSync(dir + 'ne_10m_admin_0_countries.shp')
const recs = []
for (let p = 100; p < buf.length; ) { const len = buf.readInt32BE(p + 4) * 2, c = p + 8; const rings = []; if (buf.readInt32LE(c) === 5) { const np = buf.readInt32LE(c + 36), n = buf.readInt32LE(c + 40); const st = Array.from({ length: np }, (_, i) => buf.readInt32LE(c + 44 + i * 4)); const pts = c + 44 + np * 4; st.forEach((s, i) => { const e = i + 1 < np ? st[i + 1] : n; const r = []; for (let k = s; k < e; k++) r.push([buf.readDoubleLE(pts + k * 16), buf.readDoubleLE(pts + k * 16 + 8)]); rings.push(r) }) } recs.push(rings); p = c + len }
const m = recs[names.indexOf(process.argv[2])]
const xs = m.flat().map((p) => p[0]), ys = m.flat().map((p) => p[1])
console.log(process.argv[2], 'rings', m.length, 'points', m.flat().length, 'lng', Math.min(...xs), Math.max(...xs), 'lat', Math.min(...ys), Math.max(...ys))
if (process.argv[3]) {
  const area = (r) => r.reduce((s, [x1, y1], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x1 * y2 - x2 * y1 }, 0) / 2
  const round = (r) => r.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4])
  console.log(m.map(area))
  const polygons = m.filter((r) => area(r) < 0).map((r) => [round(r)]) // outlines; holes (if any) follow
  for (const h of m.filter((r) => area(r) > 0)) polygons[0].push(round(h))
  fs.writeFileSync(process.argv[3], JSON.stringify({ [process.argv[2]]: polygons }))
}
