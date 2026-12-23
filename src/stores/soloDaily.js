import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { authReady, currentUser, database, getDb } from '../lib/firebase'
import { DAILY_SETTINGS, dailyCode, dayIn, dayStarts, nextDay } from '../lib/daily'
import { findRandomPanorama } from '../lib/randomPanorama'
import { soloSettings, soloStats } from '../lib/soloDaily'
import { usePlayerStore } from './player'

/**
 * "Your daily" in the database. Everyone gets the same places, but not the
 * group daily's, so people can play both: soloDaily/CODE, saved by the first
 * player and hidden until the day starts. Results are in soloResults/UID/CODE,
 * which only that player and the game's owner can read. Each player's time limit and scoring are
 * their own (players/UID/daily). The game store plays it.
 */
export const useSoloDailyStore = defineStore('soloDaily', () => {
  const today = ref(dayIn())
  const results = ref(null)
  const player = usePlayerStore()
  /** The settings your next daily starts with. */
  const chosen = computed(() => soloSettings(player.saved.daily))
  const stats = computed(() => soloStats(results.value, today.value, player.saved.daily))
  /** Today's result as it stands: started, or finished. */
  const mine = computed(() => results.value?.[dailyCode(today.value)] ?? null)

  const at = (path) => database.ref(getDb(), path)
  const read = async (path) => (await database.get(at(path))).val()
  const myPath = (day) => `soloResults/${currentUser.value?.uid}/${dailyCode(day)}`

  // Your results stay up to date while anything shows them.
  let stop = null
  let showing = 0
  function follow() {
    stop?.()
    stop = null
    results.value = null
    if (!showing || !currentUser.value) return
    stop = database.onValue(at(`soloResults/${currentUser.value.uid}`), (snap) => (results.value = snap.val() ?? {}), () => {})
  }
  watch(currentUser, follow)
  function show() {
    today.value = dayIn()
    if (!showing++) follow()
    return () => {
      if (!--showing) follow()
    }
  }

  async function findPlaces(day) {
    const { rounds, region, movement } = DAILY_SETTINGS
    const taken = new Set() // no country twice
    const found = await Promise.all(Array.from({ length: rounds }, () => findRandomPanorama(region, movement, { taken })))
    const locations = found.map(({ panoId, lat, lng }) => ({ panoId, lat, lng }))
    await database.set(at(`soloDaily/${dailyCode(day)}`), { createdBy: currentUser.value.uid, opensAt: dayStarts(day), locations, ready: true })
    return locations
  }

  /** The day's places. If someone else saves theirs while this device is still looking, theirs win. */
  async function placesOf(day) {
    const saved = () => read(`soloDaily/${dailyCode(day)}/locations`).catch(() => null)
    return (await saved()) ?? findPlaces(day).catch(async (e) => {
      const theirs = await saved()
      if (theirs) return theirs
      throw e
    })
  }

  let preparing = ''
  /** Finds tomorrow's places in the background, so nobody waits for them. */
  async function prepareTomorrow() {
    const day = nextDay(dayIn())
    if (preparing === day) return
    preparing = day
    try {
      if (!(await read(`soloDaily/${dailyCode(day)}/ready`))) await findPlaces(day)
    } catch {
      preparing = '' // someone else got there first, or no connection: tried again next time
    }
  }

  /** After a reload it takes a moment to find out who's signed in. */
  const signInChecked = () =>
    new Promise((resolve) => watch(authReady, (ready) => ready && resolve(), { immediate: true }))

  /** A day's result as saved, or null if it hasn't been started. */
  async function resultOf(day) {
    await signInChecked()
    if (!currentUser.value) throw new Error('Sign in with Google to play your daily.')
    return read(myPath(day))
  }

  /** The chosen settings straight from the database, for starting a game before they've arrived here. */
  const chosenNow = async () => soloSettings(await read(`players/${currentUser.value.uid}/daily`))
  /** Changes the settings for dailies not started yet. */
  const choose = ({ timeLimit, speed }) => database.set(at(`players/${currentUser.value.uid}/daily`), { timeLimit, speed })

  /** Saves that a day's game has started, with its settings and first round. Fails if the database refuses. */
  const start = (day, roundStartedAt, { timeLimit, speed, scoring }) =>
    database.update(at(myPath(day)), { day, startedAt: database.serverTimestamp(), total: 0, scoring, timeLimit, speed, roundStartedAt })
  const save = (day, values) => database.update(at(myPath(day)), values)
  const finish = (day) => save(day, { finishedAt: database.serverTimestamp() })

  return { today, results, chosen, stats, mine, show, chosenNow, choose, placesOf, prepareTomorrow, resultOf, start, save, finish }
})
