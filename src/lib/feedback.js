import { currentUser, database, getDb } from './firebase'

/**
 * Bug reports and feature requests, sent from Settings and read on the admin
 * page: feedback/UID/ID. The rules let a player add their own but not change
 * them, and the IDs, r1 to r99, are the most one account can have, so nobody
 * can fill the database.
 */

export const KINDS = {
  bug: { tab: 'Report a bug', name: 'Bug report', question: 'What went wrong?', hint: 'What were you doing, and what happened?' },
  idea: { tab: 'Suggest a feature', name: 'Feature request', question: 'What would you like to see?', hint: 'What should the game do, and when would you use it?' },
}
export const TEST_SITE = 'https://pinpoint-roam-test.firebaseapp.com'
export const TEXT_LENGTH = 2000
export const MOST_REPORTS = 99

/** The first free ID among a player's own, or null if there's none left. */
export function nextId(mine) {
  for (let n = 1; n <= MOST_REPORTS; n++) if (!mine?.[`r${n}`]) return `r${n}`
  return null
}

/**
 * Whether the signed-in player runs the game and isn't on the test site: their reports are tests, which belong
 * there. Only admins may read everyone's feedback, so asking for none of it (no ID comes after "~") tells.
 */
export async function belongsOnTestSite() {
  if (import.meta.env.MODE === 'test-site') return false
  const { get, orderByKey, query, ref, startAt } = database
  return get(query(ref(getDb(), 'feedback'), orderByKey(), startAt('~'))).then(() => true, () => false)
}

/** Sends one. Bug reports say which browser and window size they came from, to help find the bug. */
export async function sendFeedback(kind, text) {
  const { uid, name } = currentUser.value
  const list = `feedback/${uid}`
  const id = nextId((await database.get(database.ref(getDb(), list))).val())
  if (!id) throw new Error(`You've sent ${MOST_REPORTS}, which is the most one player can send.`)
  await database.update(database.ref(getDb(), `${list}/${id}`), {
    kind, text: text.trim(), name, at: database.serverTimestamp(),
    ...(kind === 'bug' && { browser: navigator.userAgent.slice(0, 300), size: `${window.innerWidth}x${window.innerHeight}` }),
  })
}

/** Everything sent, as the admin page reads it, in one list with the newest first. */
export const feedbackList = (all) =>
  Object.entries(all ?? {})
    .flatMap(([uid, sent]) => Object.entries(sent).map(([id, f]) => ({ ...f, uid, id })))
    .sort((a, b) => b.at - a.at)

/** For the owner: marks one done, or opens it again. */
export const setDone = ({ uid, id }, done) =>
  database.update(database.ref(getDb(), `feedback/${uid}/${id}`), { done: done ? database.serverTimestamp() : null })
