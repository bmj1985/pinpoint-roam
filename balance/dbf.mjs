import fs from 'node:fs'
export function readDbf(path) {
  const buf = fs.readFileSync(path)
  const count = buf.readUInt32LE(4), headerLen = buf.readUInt16LE(8), recordLen = buf.readUInt16LE(10)
  const fields = []; let offset = 1
  for (let p = 32; buf[p] !== 0x0d; p += 32) { fields.push({ name: buf.toString('latin1', p, p + 11).replace(/\0.*$/, ''), offset, length: buf[p + 16] }); offset += buf[p + 16] }
  return Array.from({ length: count }, (_, i) => Object.fromEntries(fields.map((f) => { const s = headerLen + i * recordLen + f.offset; return [f.name, buf.toString('utf8', s, s + f.length).replace(/[\s\0]+$/, '').trim()] })))
}
