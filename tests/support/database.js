/**
 * Stands in for firebase/database: the parts the game uses, kept in the tab's
 * session storage so that it survives a reload. `log` lists every write.
 */
const KEY = 'test:database'
const read = () => JSON.parse(sessionStorage.getItem(KEY) ?? '{"data":{},"log":[]}')
const listeners = new Set()
const copy = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)))
const at = (path) => path.split('/').reduce((o, k) => o?.[k], read().data) ?? null
const snapshot = (value) => ({ val: () => copy(value), exists: () => value != null })
const pause = () => new Promise((r) => setTimeout(r, 20))

function write(path, values) {
  const db = read()
  for (const [key, value] of Object.entries(values)) {
    const keys = `${path}/${key}`.split('/')
    const last = keys.pop()
    const parent = keys.reduce((o, k) => (o[k] ??= {}), db.data)
    if (value === null) delete parent[last]
    else parent[last] = value
  }
  db.log.push({ path, values })
  sessionStorage.setItem(KEY, JSON.stringify(db))
  listeners.forEach((l) => l())
}

export const getDatabase = () => ({})
export const ref = (_, path = '') => path
export const query = (path) => path
export const orderByChild = () => null
export const startAt = () => null
export const serverTimestamp = () => Date.now()
export const push = () => ({ key: `game${read().log.length}` })
export async function get(path) {
  await pause()
  return snapshot(at(path))
}
export function onValue(path, fn) {
  const send = () => fn(snapshot(at(path)))
  listeners.add(send)
  setTimeout(() => listeners.has(send) && send(), 20)
  return () => listeners.delete(send)
}
export async function update(path, values) {
  await pause()
  write(path, values)
}
export async function runTransaction(path, change) {
  await pause()
  const value = change(at(path))
  if (value === undefined) return { committed: false, snapshot: snapshot(at(path)) }
  const [, parent, key] = path.match(/^(.*)\/([^/]+)$/)
  write(parent, { [key]: value })
  return { committed: true, snapshot: snapshot(value) }
}
