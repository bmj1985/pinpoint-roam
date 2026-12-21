/**
 * Stands in for firebase/database: the parts the game uses, kept in the tab's
 * session storage so that it survives a reload. `log` lists every write. Like
 * the real rules, it gives whole lists only to admins, apart from the open
 * challenges, and refuses those too if the start time is a whole number.
 */
const KEY = 'test:database'
const read = () => JSON.parse(sessionStorage.getItem(KEY) ?? '{"data":{},"log":[]}')
const listeners = new Set()
const copy = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)))
const at = (path) => path.split('/').reduce((o, k) => o?.[k], read().data) ?? null
const snapshot = (value) => ({ val: () => copy(value), exists: () => value != null })
const pause = () => new Promise((r) => setTimeout(r, 20))

const LISTS = ['challenges', 'stats/daily', 'singlePlayer']
function checkAllowed(path, start) {
  if (!LISTS.includes(path) || sessionStorage.getItem('test:admin') === 'yes') return
  if (path === 'challenges' && start != null && !Number.isInteger(start)) return
  throw new Error('Permission denied')
}

function write(path, values) {
  if (sessionStorage.getItem('test:refuse-writes') === 'yes') throw new Error('PERMISSION_DENIED: Permission denied')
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
export const orderByChild = () => null
export const startAt = (start) => start
export const query = (path, _, start) => ({ path, start })
export const serverTimestamp = () => Date.now()
export const push = () => ({ key: `game${read().log.length}` })
export async function get(path) {
  await pause()
  checkAllowed(path)
  return snapshot(at(path))
}
export function onValue(target, fn, refused = () => {}) {
  const { path, start } = typeof target === 'string' ? { path: target } : target
  const send = () => {
    try {
      checkAllowed(path, start)
    } catch (e) {
      return refused(e)
    }
    fn(snapshot(at(path)))
  }
  listeners.add(send)
  setTimeout(() => listeners.has(send) && send(), 20)
  return () => listeners.delete(send)
}
export async function update(path, values) {
  await pause()
  write(path, values)
}
export async function set(path, value) {
  await pause()
  const [, parent, key] = path.match(/^(.*)\/([^/]+)$/)
  write(parent, { [key]: value })
}
export async function runTransaction(path, change) {
  await pause()
  const value = change(at(path))
  if (value === undefined) return { committed: false, snapshot: snapshot(at(path)) }
  const [, parent, key] = path.match(/^(.*)\/([^/]+)$/)
  write(parent, { [key]: value })
  return { committed: true, snapshot: snapshot(value) }
}
