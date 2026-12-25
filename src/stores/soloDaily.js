import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { authReady, currentUser, database, getDb } from '../lib/firebase'
import { dailyCode, dayIn, dayStarts, nextDay, TRACK_IDS, TRACKS } from '../lib/daily'
import { findRandomPanorama } from '../lib/randomPanorama'
import { countriesBefore } from '../lib/recentCountries'
import { soloStats } from '../lib/soloDaily'

/**
 * "Your daily" in the database: one game a day on each track. Everyone gets the same places, but not the
 * group daily's, so people can play both: soloDaily/CODE, saved by the first
 * player and hidden until the day starts. Results are in soloResults/UID/CODE,
 * which only that player and the game's owner can read. The game store plays it.
 */
export const useSoloDailyStore = defineStore('soloDaily', () => {
  const today = ref(dayIn())
  const results = ref(null)
  const stats = computed(() => soloStats(results.value, today.value))
  /** Today's result on a track as it stands: started, or finished. */
  const mine = (track) => results.value?.[dailyCode(today.value, track)] ?? null

  const at = (path) => database.ref(getDb(), path)
  const read = async (path) => (await database.get(at(path))).val()
  const myPath = (day, track) => `soloResults/${currentUser.value?.uid}/${dailyCode(day, track)}`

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

  const savedPlaces = (day, track) => read(`soloDaily/${dailyCode(day, track)}/locations`).catch(() => null)

  async function findPlaces(day, track) {
    const { rounds, region, movement } = TRACKS[track].settings
    const taken = new Set() // no country twice
    const recent = await countriesBefore(day, rounds, (before) => savedPlaces(before, track))
    const found = await Promise.all(Array.from({ length: rounds }, () => findRandomPanorama(region, movement, { taken, recent, rounds })))
    const locations = found.map(({ panoId, lat, lng }) => ({ panoId, lat, lng }))
    await database.set(at(`soloDaily/${dailyCode(day, track)}`), { createdBy: currentUser.value.uid, opensAt: dayStarts(day), locations, ready: true })
    return locations
  }

  /** A track's places for the day. If someone else saves theirs while this device is still looking, theirs win. */
  async function placesOf(day, track) {
    const saved = () => savedPlaces(day, track)
    return (await saved()) ?? findPlaces(day, track).catch(async (e) => {
      const theirs = await saved()
      if (theirs) return theirs
      throw e
    })
  }

  let preparing = ''
  /** Finds tomorrow's places in the background, one track after another, so nobody waits for them. */
  async function prepareTomorrow() {
    const day = nextDay(dayIn())
    if (preparing === day) return
    preparing = day
    for (const track of TRACK_IDS) {
      try {
        if (!(await read(`soloDaily/${dailyCode(day, track)}/ready`))) await findPlaces(day, track)
      } catch {
        preparing = '' // someone else got there first, or no connection: tried again next time
      }
    }
  }

  /** After a reload it takes a moment to find out who's signed in. */
  const signInChecked = () =>
    new Promise((resolve) => watch(authReady, (ready) => ready && resolve(), { immediate: true }))

  /** A day's result on a track as saved, or null if it hasn't been started. */
  async function resultOf(day, track) {
    await signInChecked()
    if (!currentUser.value) throw new Error('Sign in with Google to play your daily.')
    return read(myPath(day, track))
  }

  /** Saves that a day's game has started, with its settings and first round. Fails if the database refuses. */
  const start = (day, track, roundStartedAt, { timeLimit, speed, scoring }) =>
    database.update(at(myPath(day, track)), { day, startedAt: database.serverTimestamp(), total: 0, scoring, timeLimit, speed, roundStartedAt })
  const save = (day, track, values) => database.update(at(myPath(day, track)), values)
  const finish = (day, track) => save(day, track, { finishedAt: database.serverTimestamp() })

  return { today, results, stats, mine, show, placesOf, prepareTomorrow, resultOf, start, save, finish }
})
