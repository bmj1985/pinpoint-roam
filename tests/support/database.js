/**
 * Stands in for firebase/database: the parts the game uses, kept in the tab's
 * session storage so that it survives a reload. `log` lists every write. Like
 * the real rules, it gives whole lists only to admins, and won't delete a
 * challenge that still has results.
 */
const KEY = 'test:database'
const read = () => JSON.parse(sessionStorage.getItem(KEY) ?? '{"data":{},"log":[]}')
const listeners = new Set()
const copy = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)))
const at = (path) => path.split('/').reduce((o, k) => o?.[k], read().data) ?? null
const snapshot = (value) => ({ val: () => copy(value), exists: () => value != null })
const pause = () => new Promise((r) => setTimeout(r, 20))

const LISTS = ['pageViews', 'checks', 'challenges', 'stats/daily', 'singlePlayer', 'soloResults', 'feedback']
function checkAllowed(path) {
  if (path === 'soloResults' && sessionStorage.getItem('test:refuse-solo') === 'yes') throw new Error('Permission denied')
  if (!LISTS.includes(path) || sessionStorage.getItem('test:admin') === 'yes') return
  throw new Error('Permission denied')
}

function write(path, values) {
  if (sessionStorage.getItem('test:refuse-writes') === 'yes') throw new Error('PERMISSION_DENIED: Permission denied')
  if (path.startsWith('myChallenges/') && sessionStorage.getItem('test:refuse-lists') === 'yes') throw new Error('PERMISSION_DENIED: Permission denied')
  if (path.startsWith('checks/') && sessionStorage.getItem('test:refuse-checks') === 'yes') throw new Error('PERMISSION_DENIED: Permission denied')
  // The owner's own page views are refused, though Delete my data still works.
  if (path.startsWith('pageViews/') && (sessionStorage.getItem('test:admin') === 'yes' || sessionStorage.getItem('test:refuse-pages') === 'yes')) throw new Error('PERMISSION_DENIED: Permission denied')
  if (path === 'pageViews' && sessionStorage.getItem('test:admin') !== 'yes') throw new Error('PERMISSION_DENIED: Permission denied')
  const db = read()
  for (const [key, value] of Object.entries(values)) {
    const keys = `${path}/${key}`.split('/').filter(Boolean)
    if (value === null && keys.length === 2 && keys[0] === 'challenges' && Object.keys(at(keys.join('/'))?.results ?? {}).length) {
      throw new Error('PERMISSION_DENIED: Permission denied')
    }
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
export const serverTimestamp = () => Date.now()
let pushed = 0
export const push = () => ({ key: `push${Date.now()}${pushed++}` })
/** Only what the admin page asks for: a list's entries from a key on, or up to one. */
export const orderByKey = () => null
export const startAt = (first) => ({ first })
export const endAt = (last) => ({ last })
export const orderByValue = () => 'value'
export const query = (path, order, range) => ({ path, order, ...range })
export async function get(asked) {
  await pause()
  const { path, first = '', last = '~' } = typeof asked === 'string' ? { path: asked } : asked
  checkAllowed(path)
  const value = at(path)
  return snapshot(typeof asked === 'object' && value ? Object.fromEntries(Object.entries(value).filter(([key]) => key >= first && key <= last)) : value)
}
export function onValue(path, fn, refused = () => {}) {
  // A query by value, as the list for everyone makes: its entries from a value on.
  const from = path.order === 'value' ? path.first : null
  path = path.path ?? path
  const pick = (value) => (from === null || !value ? value : Object.fromEntries(Object.entries(value).filter(([, v]) => v >= from)))
  let last // like the real thing, only a change is passed on
  const send = () => {
    try {
      checkAllowed(path)
    } catch (e) {
      return refused(e)
    }
    const value = pick(at(path))
    if (JSON.stringify(value) === last) return
    last = JSON.stringify(value)
    fn(snapshot(value))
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
