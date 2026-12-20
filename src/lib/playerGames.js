import { watch } from 'vue'
import { authReady, currentUser, database, getDb } from './firebase'
import { speedCounts } from './movement'
import { deviceOf, isLiveSite } from './usage'

/**
 * Single player games of people who are already signed in with Google, for the
 * admin page. Each game is one small record under the player's account: the
 * settings, rounds played and points, but no places or guesses. Nobody has to
 * sign in, and games without a sign-in are only in the daily totals (usage.js).
 * If saving fails, the game carries on.
 */

let game = null

// The database's functions arrive with the rest of Firebase (see firebase.js); whoever is signed in has them.
const dbRef = (...args) => database.ref(...args)
const push = (...args) => database.push(...args)
const serverTimestamp = () => database.serverTimestamp()
const update = (...args) => database.update(...args)

/** After a reload it takes a moment to find out who's signed in. */
const signInChecked = () =>
  new Promise((resolve) => watch(authReady, (ready) => ready && resolve(), { immediate: true }))

async function save(values) {
  await signInChecked()
  // Signed out or switched accounts mid-game: leave the record as it was.
  if (!game || currentUser.value?.uid !== game.uid) return
  await update(dbRef(getDb(), `singlePlayer/${game.uid}/${game.id}`), values)
}
const quietly = (promise) => promise.catch(() => {})

/** Starts a record, if someone is signed in. Returns what resumeRecord needs to carry on with it. */
export function recordGame(settings) {
  const { region, movement, rounds, timeLimit } = settings
  game = null
  const user = currentUser.value
  if (!user || !isLiveSite()) return null
  game = { uid: user.uid, id: push(dbRef(getDb(), `singlePlayer/${user.uid}`)).key }
  quietly(save({
    name: user.name, startedAt: serverTimestamp(),
    region, movement, rounds, timeLimit, speed: speedCounts(settings), device: deviceOf(),
    played: 0, points: 0,
  }))
  return game
}

/** Carries on with a game's record after a reload. */
export function resumeRecord(saved) {
  game = saved
}

/** Updates the record after each round. */
export const recordRound = (played, points) => quietly(save({ played, points }))

/** Closes the record; after this the database won't let it change. */
export const recordFinish = () => quietly(save({ finishedAt: serverTimestamp() }))
