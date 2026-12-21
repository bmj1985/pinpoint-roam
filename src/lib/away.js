/**
 * How often and how long a player left the game during a challenge round:
 * another tab or app, a locked screen, a closed page or Exit. Only the count
 * and the time, never where they went. Kept on the device until the round's
 * guess is saved, so a reload doesn't lose it.
 *
 * `id` names one player's round, e.g. "uid/CODE2/0".
 */
const KEY = 'pinpoint-roam:away'
const MAX_AWAY = 604_800 // a week, as in database.rules.json
let memory = null // used only if the browser won't store anything

function load(id) {
  let record = memory
  try {
    record ??= JSON.parse(localStorage.getItem(KEY))
  } catch {}
  return record?.id === id ? record : null
}
function save(record) {
  memory = null
  try {
    if (record) localStorage.setItem(KEY, JSON.stringify(record))
    else localStorage.removeItem(KEY)
  } catch {
    memory = record
  }
}

const leave = (record) => (record.leftAt ? record : { ...record, count: record.count + 1, leftAt: Date.now() })
const come = (record) =>
  record.leftAt ? { ...record, ms: record.ms + Math.max(0, Date.now() - record.leftAt), leftAt: null } : record

/** Follows a round from when it's on screen. Returns a function to call when it no longer is. */
export function watchAway(id) {
  save(come(load(id) ?? { id, count: 0, ms: 0, leftAt: null }))
  const onChange = () => {
    const record = load(id)
    if (record) save(document.visibilityState === 'hidden' ? leave(record) : come(record))
  }
  document.addEventListener('visibilitychange', onChange)
  return () => {
    document.removeEventListener('visibilitychange', onChange)
    const record = load(id)
    if (record) save(leave(record)) // left the round before guessing
  }
}

/** A round's time away so far, as it's saved: { away, awaySeconds }. */
export function awayFrom(id) {
  const record = load(id)
  const { count, ms } = record ? come(record) : { count: 0, ms: 0 }
  return { away: Math.min(MAX_AWAY, count), awaySeconds: Math.min(MAX_AWAY, Math.round(ms / 1000)) }
}

/** Drops a round's record once its guess is saved. */
export function forgetAway(id) {
  if (load(id)) save(null)
}
