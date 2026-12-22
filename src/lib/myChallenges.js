import { database, getDb } from './firebase'
import { isDailyCode } from './daily'

/**
 * Notes a challenge on the player's own list (myChallenges/UID, as code and
 * closing time), which only they can read. Unless its creator listed a
 * challenge for everyone (below), whoever isn't on one needs its link or code. The daily is open to
 * everyone and its code follows from the date, so it's never listed. If this
 * fails, the game carries on, and opening the challenge again tries again.
 */
export function listChallenge(uid, code, closesAt) {
  if (!uid || !closesAt || isDailyCode(code)) return
  database.set(database.ref(getDb(), `myChallenges/${uid}/${code}`), closesAt).catch(() => {})
}

/**
 * Puts a challenge on the list everyone signed in can read (listedChallenges,
 * as code and closing time). The database only takes it from the challenge's
 * creator, and only if they listed it when they made it.
 */
export function listForEveryone(code, closesAt) {
  database.set(database.ref(getDb(), `listedChallenges/${code}`), closesAt).catch(() => {})
}
