import { ref } from 'vue'
import { currentUser, database, getDb } from './firebase'
import { isDailyCode } from './daily'

/** How long to wait before each new try, in ms, when a save is refused. */
const RETRY_AFTER = [1_000, 4_000, 10_000]

/** Challenges that still aren't on their player's list after every try: { code: uid }. */
export const unlisted = ref({})

/** The saves under way, by "UID/CODE". */
const saving = new Set()

// What still has to be saved, { code: closesAt }, is kept in the browser too,
// in case the game is closed first.
const waitingKey = (uid) => `pinpoint-roam:unlisted:${uid}`
function waiting(uid) {
  try {
    return JSON.parse(localStorage.getItem(waitingKey(uid))) ?? {}
  } catch {
    return {}
  }
}
function setWaiting(uid, codes) {
  try {
    if (Object.keys(codes).length) localStorage.setItem(waitingKey(uid), JSON.stringify(codes))
    else localStorage.removeItem(waitingKey(uid))
  } catch {}
}

/**
 * Notes a challenge on the player's own list (myChallenges/UID, as code and
 * closing time), which only they can read. Unless its creator listed a
 * challenge for everyone (below), whoever isn't on one needs its link or code.
 * The daily is open to everyone and its code follows from the date, so it's
 * never listed. The game carries on meanwhile: if this fails, it's tried again
 * a few times, then reported in `unlisted`, and tried once more the next time
 * the game opens.
 */
export function listChallenge(uid, code, closesAt) {
  if (!uid || !closesAt || isDailyCode(code)) return
  setWaiting(uid, { ...waiting(uid), [code]: closesAt })
  save(uid, code, closesAt)
}

/** Tries again to list whatever this browser couldn't. */
export function retryListings(uid) {
  for (const [code, closesAt] of Object.entries(waiting(uid))) save(uid, code, closesAt)
}

/** Stops trying to list a challenge: it's listed now, or gone. */
export function forgetListing(uid, code) {
  saving.delete(`${uid}/${code}`)
  const { [code]: _, ...rest } = waiting(uid)
  setWaiting(uid, rest)
  const { [code]: __, ...others } = unlisted.value
  unlisted.value = others
}

async function save(uid, code, closesAt) {
  const id = `${uid}/${code}`
  if (saving.has(id)) return
  saving.add(id)
  for (const delay of [0, ...RETRY_AFTER]) {
    if (delay) await new Promise((r) => setTimeout(r, delay))
    if (!saving.has(id)) return // forgotten
    if (currentUser.value?.uid !== uid) return void saving.delete(id) // signed out
    try {
      await database.set(database.ref(getDb(), `myChallenges/${uid}/${code}`), closesAt)
      return forgetListing(uid, code)
    } catch {}
  }
  // A challenge that was deleted can't be listed, and needn't be.
  const gone = await database.get(database.ref(getDb(), `challenges/${code}`)).then((snap) => !snap.exists(), () => false)
  if (!saving.delete(id)) return
  if (gone) forgetListing(uid, code)
  else unlisted.value = { ...unlisted.value, [code]: uid }
}

/**
 * Puts a challenge on the list everyone signed in can read (listedChallenges,
 * as code and closing time). The database only takes it from the challenge's
 * creator, and only while they have it listed.
 */
export function listForEveryone(code, closesAt) {
  database.set(database.ref(getDb(), `listedChallenges/${code}`), closesAt).catch(() => {})
}

/** Lists an open challenge for everyone, or makes it link-only again. Only its creator can; whoever has joined stays in. */
export const setListed = (code, closesAt, listed) =>
  database.update(database.ref(getDb()), {
    [`challenges/${code}/listed`]: listed || null,
    [`listedChallenges/${code}`]: listed ? closesAt : null,
  })
