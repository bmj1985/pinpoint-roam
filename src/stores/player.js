import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { currentUser, database, getDb } from '../lib/firebase'
import { ALL_BADGES, gameBadges, streakOf, streakPath, winBadges } from '../lib/badges'
import { countryFound } from '../lib/places'

/**
 * Your streak and badges (players/UID in the database), and the badges just
 * earned, for the note at the top of the screen. Writes only add: the rules
 * refuse a badge twice.
 */
export const usePlayerStore = defineStore('player', () => {
  const saved = ref({})
  const loaded = ref(false)
  const justEarned = ref([])
  let stop = null
  let waiting = []

  const playerRef = (uid = currentUser.value?.uid) => database.ref(getDb(), `players/${uid}`)

  watch(currentUser, (user) => {
    stop?.()
    stop = null
    saved.value = {}
    loaded.value = false
    if (!user) return
    stop = database.onValue(playerRef(user.uid), (snap) => {
      saved.value = snap.val() ?? {}
      loaded.value = true
      waiting.splice(0).forEach((go) => go())
    }, () => {})
  }, { immediate: true })

  /** Runs once what's saved has arrived, so nothing is worked out from an empty record. */
  const whenLoaded = () => (loaded.value ? Promise.resolve() : new Promise((go) => waiting.push(go)))

  /** `playedAt` is when the game that earned the badges was played, which can be long before its board is opened; without it, now. */
  async function save(changes, badges, playedAt) {
    if (!Object.keys(changes).length && !badges.length) return
    for (const id of badges) changes[`badges/${id}`] = playedAt ?? database.serverTimestamp()
    try {
      await database.update(playerRef(), changes)
      justEarned.value = [...justEarned.value, ...ALL_BADGES.filter((b) => badges.includes(b.id))]
    } catch {} // a badge is never worth an error on screen
  }

  /** After a finished challenge: badges for its rounds, the rounds and countries it pinned right, how close, and if it's one of a day's games, that game's streak. */
  async function recordGame({ code, rounds, total, locations, daily, track, playedAt }) {
    if (!currentUser.value) return
    const countries = await Promise.all(rounds.map((r, i) => countryFound(r, locations[i]).catch(() => null)))
    await whenLoaded()
    const earned = gameBadges({ code, rounds, total, countries, daily, track }, saved.value)
    const changes = {}
    for (const key of earned.countries) changes[`countries/${key}`] = true
    if (earned.right && saved.value.right?.[code] !== earned.right) changes[`right/${code}`] = earned.right
    for (const [range, n] of Object.entries(earned.close)) if (saved.value.close?.[code]?.[range] !== n) changes[`close/${code}/${range}`] = n
    const before = streakOf(saved.value, track)
    if (earned.streak && JSON.stringify(earned.streak) !== JSON.stringify(before && { count: before.count, best: before.best, lastDay: before.lastDay })) {
      changes[streakPath(track)] = earned.streak
    }
    await save(changes, earned.badges, playedAt)
  }

  /** After seeing a closed challenge's final board: a win if you came first. */
  async function recordBoard(code, board) {
    if (!currentUser.value) return
    await whenLoaded()
    const { win, badges } = winBadges(code, board, saved.value)
    if (win) await save({ [`wins/${code}`]: board.players }, badges, board.playedAt)
  }

  /** Players' streaks on a track, for its leaderboard: { uid: streak }. */
  async function streaksOf(uids, track) {
    const all = await Promise.all(uids.map((uid) =>
      database.get(database.ref(getDb(), `players/${uid}/${streakPath(track)}`)).then((s) => [uid, s.val()], () => [uid, null])))
    return Object.fromEntries(all)
  }

  const dismiss = () => (justEarned.value = [])

  return { saved, justEarned, recordGame, recordBoard, streaksOf, dismiss }
})
