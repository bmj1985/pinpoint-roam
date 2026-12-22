import { isDailyCode } from './daily'
import { currentUser, database, getDb } from './firebase'
import { forgetListing } from './myChallenges'

/**
 * What a player can do with a challenge they created: 'delete' it while nobody
 * else has started it, and only 'hide' it from their own lists after that, so
 * nobody loses a score. Null if it isn't theirs, or is a daily.
 */
export function removalFor(code, c, uid) {
  if (!uid || c?.createdBy !== uid || isDailyCode(code)) return null
  return Object.keys(c.results ?? {}).some((id) => id !== uid) ? 'hide' : 'delete'
}

/**
 * Deletes a challenge for good. False if someone else has started it.
 *
 * The database rules only let a challenge go once it has no results at all, as
 * they can't tell whose are in there. So the creator's own result goes first,
 * and is put back if someone starts at that very moment.
 */
export async function deleteChallenge(code) {
  const { uid } = currentUser.value
  const at = (path) => database.ref(getDb(), path)
  const read = async () => (await database.get(at(`challenges/${code}`))).val()
  const c = await read()
  if (c) {
    if (removalFor(code, c, uid) !== 'delete') return false
    const mine = c.results?.[uid]
    if (mine) await database.set(at(`challenges/${code}/results/${uid}`), null)
    try {
      await database.set(at(`challenges/${code}`), null)
    } catch (e) {
      if (mine) await database.set(at(`challenges/${code}/results/${uid}`), mine)
      if (removalFor(code, await read(), uid) === 'hide') return false
      throw e
    }
  }
  forgetListing(uid, code)
  // The lists skip one that's gone, so these failing does no harm.
  if (c?.listed) await database.set(at(`listedChallenges/${code}`), null).catch(() => {})
  await database.set(at(`myChallenges/${uid}/${code}`), null).catch(() => {})
  return true
}
