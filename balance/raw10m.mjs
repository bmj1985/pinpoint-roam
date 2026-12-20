// Prints whether raw (unsimplified) NE 10m shapes contain the test points.
import fs from 'node:fs'
import { execSync } from 'node:child_process'
const dir = process.argv[2]
const buf = fs.readFileSync(dir + '/ne_10m_admin_0_countries.shp')
// minimal reader (same as build script)
const recs = []
for (let p = 100; p < buf.length; ) { const len = buf.readInt32BE(p + 4) * 2, c = p + 8; const rings = []; if (buf.readInt32LE(c) === 5) { const np = buf.readInt32LE(c + 36), n = buf.readInt32LE(c + 40); const st = Array.from({ length: np }, (_, i) => buf.readInt32LE(c + 44 + i * 4)); const pts = c + 44 + np * 4; st.forEach((s, i) => { const e = i + 1 < np ? st[i + 1] : n; const r = []; for (let k = s; k < e; k++) r.push([buf.readDoubleLE(pts + k * 16), buf.readDoubleLE(pts + k * 16 + 8)]); rings.push(r) }) } recs.push(rings); p = c + len }
const dbf = fs.readFileSync(dir + '/ne_10m_admin_0_countries.dbf'); const count = dbf.readUInt32LE(4), hl = dbf.readUInt16LE(8), rl = dbf.readUInt16LE(10); let off = 1, f; for (let q = 32; dbf[q] !== 0x0d; q += 32) { const nm = dbf.toString('latin1', q, q + 11).replace(/\0.*$/, ''); if (nm === 'NAME') f = { off, len: dbf[q + 16] }; off += dbf[q + 16] }
const names = Array.from({ length: count }, (_, i) => dbf.toString('utf8', hl + i * rl + f.off, hl + i * rl + f.off + f.len).replace(/[\s\0]+$/, ''))
const inRing = (ring, x, y) => { let ins = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins } return ins }
const pts = [[43.7453, 7.3938], [43.7508, 7.4254], [18.4427, 103.4165], [17.8082, 104.359], [20.3953, 100.2936], [47.1178, 9.5129], [47.1658, 9.4888], [42.5058, 1.443], [43.7397, 7.427]]
for (const [lat, lng] of pts) console.log(lat, lng, names.filter((n, i) => recs[i].some((r) => inRing(r, lng, lat))).join(','))
const m = recs[names.indexOf('Monaco')]; const xs = m.flat().map((p) => p[0]); console.log('Monaco raw lng', Math.min(...xs), Math.max(...xs), 'points', m.flat().length)
