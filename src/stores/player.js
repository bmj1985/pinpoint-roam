import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { currentUser, database, getDb } from '../lib/firebase'
import { ALL_BADGES, gameBadges, streakOf, streakOn, streakPath, winBadges } from '../lib/badges'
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
  async function recordGame({ code, rounds, total, locations, daily, track, playedAt, streakSaved }) {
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
    if (daily && !streakSaved) await saveStreakOn(code, streakOn(earned.streak, daily))
  }

  /** Keeps a daily's streak with its result, for good: its board shows how long it was that day, whatever comes after. */
  async function saveStreakOn(code, streak) {
    if (!streak) return
    try {
      await database.update(database.ref(getDb(), `challenges/${code}/results/${currentUser.value.uid}`), { streak })
    } catch {} // saved already, or by rules from before this: the board works it out
  }

  /** After seeing a closed challenge's final board: a win if you came first. */
  async function recordBoard(code, board) {
    if (!currentUser.value) return
    await whenLoaded()
    const { win, badges } = winBadges(code, board, saved.value)
    if (win) await save({ [`wins/${code}`]: board.players }, badges, board.playedAt)
  }

  /**
   * Keeps up with players' streaks on a track, for its leaderboard: `changed(uid, streak)` runs with each one's, then
   * whenever it changes. Returns what stops it. A friend's result is on the board before their streak takes it in, so
   * reading it once isn't enough.
   */
  function watchStreaks(uids, track, changed) {
    const stops = uids.map((uid) =>
      database.onValue(database.ref(getDb(), `players/${uid}/${streakPath(track)}`), (s) => changed(uid, s.val()), () => changed(uid, null)))
    return () => stops.forEach((end) => end())
  }

  const dismiss = () => (justEarned.value = [])

  return { saved, justEarned, recordGame, recordBoard, watchStreaks, dismiss }
})
