import { dailyCode, FIRST_DAILY, latestDay, nextDay, TRACK_IDS, TRACKS } from './daily'
import { currentUser, database, deleteAccount, getDb } from './firebase'
import { FIRST_VIEWS } from './pageViews'

/**
 * Everything the database holds under a player. Their results sit inside
 * challenges, with their round checks beside them: the ones on their own list, and any daily so far, as those are
 * never listed. Challenges they `created` stay, without their name. Their page
 * views are kept by day. Taking away one that isn't there does no harm.
 */
export function pathsOf(uid, codes, today = latestDay(), created = []) {
  const all = new Set(codes)
  for (let day = FIRST_DAILY; day <= today; day = nextDay(day)) {
    for (const track of TRACK_IDS) if (day >= TRACKS[track].first) all.add(dailyCode(day, track))
  }
  const viewDays = []
  for (let day = FIRST_VIEWS; day <= today; day = nextDay(day)) viewDays.push(day)
  return [
    ...['players', 'myChallenges', 'hiddenChallenges', 'singlePlayer', 'soloResults', 'feedback'].map((list) => `${list}/${uid}`),
    ...viewDays.map((day) => `pageViews/${day}/${uid}`),
    ...[...all].flatMap((code) => [`challenges/${code}/results/${uid}`, `checks/${code}/${uid}`]),
    ...created.map((code) => `challenges/${code}/creatorName`),
  ]
}

/** What this browser kept: games in progress, best scores and so on, but not the display settings. */
function clearDevice() {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    for (const key of keys) if (key.startsWith('pinpoint-roam:') && key !== 'pinpoint-roam:settings') localStorage.removeItem(key)
  } catch {}
}

/** Deletes the signed-in player's data, all at once or not at all, and then their account. */
export async function deleteMyData() {
  const { uid } = currentUser.value
  const read = async (path) => Object.keys((await database.get(database.ref(getDb(), path))).val() ?? {})
  const codes = [...(await read(`myChallenges/${uid}`)), ...(await read(`players/${uid}/wins`))]
  // The rules refuse the whole deletion if it touches someone else's challenge, so only their own are named.
  const creators = await Promise.all(codes.map(async (code) => (await database.get(database.ref(getDb(), `challenges/${code}/createdBy`))).val()))
  const created = [...new Set(codes.filter((_, i) => creators[i] === uid))]
  await database.update(database.ref(getDb()), Object.fromEntries(pathsOf(uid, codes, latestDay(), created).map((path) => [path, null])))
  clearDevice()
  await deleteAccount()
}
