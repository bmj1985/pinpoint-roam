import { database, getDb } from './firebase'
import { isDailyCode } from './daily'

/**
 * Notes a challenge on the player's own list (myChallenges/UID, as code and
 * closing time), which only they can read. Challenges can't be listed any
 * other way: whoever isn't on one needs its link or code. The daily is open to
 * everyone and its code follows from the date, so it's never listed. If this
 * fails, the game carries on, and opening the challenge again tries again.
 */
export function listChallenge(uid, code, closesAt) {
  if (!uid || !closesAt || isDailyCode(code)) return
  database.set(database.ref(getDb(), `myChallenges/${uid}/${code}`), closesAt).catch(() => {})
}
