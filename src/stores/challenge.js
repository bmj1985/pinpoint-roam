import { awayFrom, forgetAway } from '../lib/away'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { currentUser, database, ensureUser, firebaseConfigured, getDb } from '../lib/firebase'
import { LONG_GAME } from '../lib/rounds'
import { findRandomPanorama } from '../lib/randomPanorama'
import { FAMOUS, loadFamousPlaces } from '../lib/famous'
import { judgeGuess, maxRoundScore, newScoring, usesPlaces } from '../lib/geo'
import { preparePlaces } from '../lib/places'
import { MOVE, startDelay } from '../lib/movement'
import { latestVersion } from '../lib/newVersion'
import { cleanName } from '../lib/openChallenges'
import { challengePath, CHALLENGES, leave, push, replace, route } from '../lib/route'
import { count, deviceOf, zoneKey } from '../lib/usage'
import { CODE_LENGTH, randomCode } from '../lib/codes'
import { countriesBefore, recentCountries, rememberCountry } from '../lib/recentCountries'
import { byTotal, hasFinished } from '../lib/roundRankings'
import { creatorLine } from '../lib/creator'
import { googlePhoto } from '../lib/photo'
import { listChallenge, listForEveryone } from '../lib/myChallenges'
import { boardCloses, dailyCode, dailyName, dayIn, dayOfCode, dayStarts, isDailyCode, nameOfCode, nextDay, nextMidnight, THE_DAILY, TRACK_IDS, TRACKS } from '../lib/daily'

export { CODE_LENGTH }

// The database's functions arrive with the rest of Firebase, after the game is on screen (see firebase.js).
// Everything here that uses them follows a sign-in, which needs Firebase too, so they're in by then.
const dbRef = (...args) => database.ref(...args)
const get = (...args) => database.get(...args)
const onValue = (...args) => database.onValue(...args)
const runTransaction = (...args) => database.runTransaction(...args)
const serverTimestamp = () => database.serverTimestamp()
const update = (...args) => database.update(...args)
const set = (...args) => database.set(...args)
const HOUR_MS = 3_600_000
export const MAX_WINDOW_HOURS = 168
/** How many places are looked for at a time: a game can have over 200, and Google turns away too many questions at once. */
const SEARCHES_AT_ONCE = 10

/** Pin colours, given to players in the order they finished. */
export const PLAYER_COLORS = ['#f59e0b', '#7c3aed', '#2563eb', '#db2777', '#dc2626', '#4b5563', '#65a30d', '#0891b2']

export function normaliseCode(raw) {
  return (raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** The link that opens a challenge straight away. */
export function challengeLink(code) {
  return window.location.origin + challengePath(code)
}

/** Firebase returns lists as arrays or as objects keyed by index; this always gives an array. */
const asList = (v) => (Array.isArray(v) ? v : Object.values(v ?? {}))

export const useChallengeStore = defineStore('challenge', () => {
  const code = ref('')
  /** Results are keyed by the Google account, so a player has one entry on every device. */
  const uid = computed(() => currentUser.value?.uid ?? '')
  /** A code from a shared link, waiting for the player to sign in. */
  const pendingCode = ref('')
  const challenge = ref(null)
  const serverOffset = ref(0)
  const now = ref(Date.now())
  const busy = ref('') // the reason, shown in the loading overlay
  const error = ref('')
  const justCreated = ref(false)
  /** Set when you finish a challenge in this visit, until the leaderboard has taken note of it (see takeFinished). */
  const justFinished = ref(false)

  let opening = 0 // counts up, so a challenge that loads after you've left doesn't open
  let unsubscribers = []
  let clock = null

  const serverNow = () => Date.now() + serverOffset.value

  const active = computed(() => Boolean(code.value && challenge.value))
  // Challenges made before the Movement setting don't have one: those allow moving.
  const settings = computed(() => ({
    movement: MOVE,
    ...(challenge.value?.settings ?? { rounds: 5, timeLimit: 0, region: 'world' }),
  }))
  /** What its creator called it, or '' if they didn't. */
  const name = computed(() => (challenge.value && isDaily.value ? nameOfCode(code.value) : challenge.value?.name ?? ''))
  /** Whether its creator listed it for everyone, rather than link-only. */
  const listed = computed(() => Boolean(challenge.value?.listed))
  /** "Created by Luke B.", or '' if there's nobody to name. */
  const creator = computed(() => creatorLine(code.value, challenge.value, uid.value))
  /** Whether this is a daily challenge. */
  const isDaily = computed(() => isDailyCode(code.value))
  /** Which day's, as "2026-12-21", or null if it isn't one. */
  const daily = computed(() => (isDaily.value ? dayOfCode(code.value) : null))
  const locations = computed(() => asList(challenge.value?.locations))
  const closesAt = computed(() => challenge.value?.closesAt ?? 0)
  const closed = computed(() => now.value >= closesAt.value)
  /**
   * Whether this is the daily of a day that's over here, though its board stays open until it's over everywhere.
   * Midnight is a hard stop: from then on it can't be started, carried on or finished.
   */
  const dayOver = computed(() => isDaily.value && daily.value < dayIn(now.value))
  /** When your own time to play it is up: for a daily, your midnight. */
  const playBy = computed(() => (isDaily.value ? Math.min(nextMidnight(now.value), closesAt.value) : closesAt.value))
  const myResult = computed(() => challenge.value?.results?.[uid.value] ?? null)
  const myRounds = computed(() => asList(myResult.value?.rounds))
  const finished = computed(() => Boolean(myResult.value?.finishedAt))
  /** Index of the round being played (or about to be): the number of rounds already played. */
  const roundIndex = computed(() => myRounds.value.length)
  const allRoundsPlayed = computed(() => roundIndex.value >= settings.value.rounds)
  const maxScore = computed(() => settings.value.rounds * maxRoundScore(settings.value))

  /** Which screen to show: created | intro | playing | round-result | standings. */
  const view = computed(() => {
    if (!challenge.value) return null
    if (finished.value || closed.value || dayOver.value) return 'standings'
    if (justCreated.value && !myResult.value) return 'created'
    if (!myResult.value) return 'intro'
    if (myResult.value.roundStartedAt) return 'playing'
    return myRounds.value.length ? 'round-result' : 'intro'
  })

  /** Everyone's results. `done` is whether they count in the standings: they played every round. */
  const allResults = computed(() =>
    Object.entries(challenge.value?.results ?? {}).map(([id, r]) => ({
      id, ...r, rounds: asList(r.rounds), done: hasFinished(r, settings.value.rounds),
    })),
  )
  /** Players who are done, best total first (then the shorter total distance), each with a pin colour. */
  const standings = computed(() =>
    byTotal(
      allResults.value
        .filter((r) => r.done)
        // In the order they finished; someone yet to open the leaderboard comes after those who have.
        .sort((a, b) => (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity))
        .map(({ done, ...r }, i) => ({ ...r, color: PLAYER_COLORS[i % PLAYER_COLORS.length] })),
    ),
  )
  const stillPlaying = computed(() => allResults.value.filter((r) => !r.done && !(dayOver.value && r.id === uid.value)))
  /** Whether your midnight came before you had finished this daily. */
  const cutOff = computed(() => dayOver.value && allResults.value.some((r) => r.id === uid.value && !r.done))
  /** Everyone who has started, in the order they started: who's playing, without scores. */
  const players = computed(() =>
    [...allResults.value]
      .sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0))
      .map(({ id, name, photoURL, done }) => ({ id, name, photoURL, finished: done })),
  )

  const challengeRef = (path = '') => dbRef(getDb(), `challenges/${code.value}${path ? `/${path}` : ''}`)
  const myRef = () => challengeRef(`results/${uid.value}`)
  /** Names your round for away.js. */
  const roundId = (index) => `${uid.value}/${code.value}/${index}`
  /**
   * Saves when a round started and ended, by the database's clock, and time
   * away, where only an admin can read them (see cheatFlags.js). The game never
   * waits for it, or stops if it fails.
   */
  function saveCheck(index, values) {
    update(dbRef(getDb(), `checks/${code.value}/${uid.value}/${index}`), values).catch(() => {})
  }

  async function withBusy(reason, fn) {
    busy.value = reason
    error.value = ''
    try {
      return await fn()
    } catch (e) {
      error.value = e.message
    } finally {
      busy.value = ''
    }
  }

  function signIn() {
    return ensureUser()
  }

  function watchServerTime() {
    if (clock) return
    unsubscribers.push(
      onValue(dbRef(getDb(), '.info/serverTimeOffset'), (snap) => {
        serverOffset.value = snap.val() ?? 0
      }),
    )
    clock = setInterval(() => { now.value = serverNow() }, 1000)
  }

  function subscribe() {
    unsubscribers.push(
      onValue(challengeRef(), (snap) => {
        if (!snap.exists()) { // its creator deleted it
          close()
          error.value = 'This challenge was deleted.'
          return
        }
        challenge.value = snap.val()
      }),
    )
  }

  /** Stops showing the challenge, leaving the address alone. */
  function unload() {
    opening++
    unsubscribers.forEach((off) => off())
    unsubscribers = []
    clearInterval(clock)
    clock = null
    challenge.value = null
    code.value = ''
    justFinished.value = false
    justCreated.value = false
  }

  /** Back to the Challenge tab. */
  function close() {
    unload()
    leave('challenge')
  }

  /** Opens a challenge by its code, from the menu or because its address is in the address bar. */
  function open(rawCode) {
    if (code.value) unload()
    const turn = ++opening
    return withBusy('Opening the challenge…', async () => {
      const c = normaliseCode(rawCode)
      try {
        await load(c, turn)
      } catch (e) {
        // Keep the address while it waits for a sign-in, so a reload still finds the challenge.
        if (turn === opening && !pendingCode.value && route.value.page === 'challenge') replace(CHALLENGES)
        throw e
      }
    })
  }

  async function load(c, turn) {
    if (c.length !== CODE_LENGTH) throw new Error(`Challenge codes are ${CODE_LENGTH} characters.`)
    if (!currentUser.value) {
      pendingCode.value = c
      throw new Error(`Sign in with Google to open challenge ${c}.`)
    }
    pendingCode.value = ''
    await signIn()
    const snap = await get(dbRef(getDb(), `challenges/${c}`))
    if (turn !== opening) return
    if (!snap.exists()) throw new Error(`There's no challenge with the code ${c}.`)
    const { results } = snap.val()
    if (isDailyCode(c) && dayOfCode(c) > dayIn(serverNow()) && !results?.[uid.value]) { // from a friend whose day has started
      throw new Error('This daily starts at midnight your time.')
    }
    code.value = c
    challenge.value = snap.val()
    now.value = Date.now()
    if (route.value.page === 'challenge') replace(challengePath(c))
    else push(challengePath(c))
    // One you joined before there were lists, or whose listing didn't get through.
    if (challenge.value.createdBy === uid.value || myResult.value) listChallenge(uid.value, c, closesAt.value)
    if (challenge.value.listed && challenge.value.createdBy === uid.value) listForEveryone(c, closesAt.value)
    watchServerTime()
    subscribe()
  }

  /** Creates a challenge: picks every location up front so everyone plays the same places. */
  function create({ name: rawName, listed, rounds, timeLimit, speed, region, movement, windowHours }) {
    return withBusy('Finding locations…', async () => {
      // Never closing before one person could play every round at the full time limit, unless that takes over a week.
      const hours = Math.min(MAX_WINDOW_HOURS, Math.max(1, Number(windowHours) || 24, (rounds * (timeLimit || 0)) / 3600))
      const user = await signIn()
      await latestVersion()
      watchServerTime()
      const settings = { rounds, timeLimit, speed, region, movement, scoring: newScoring({ region, movement, timeLimit, speed }) }
      await saveNew({
        ...(cleanName(rawName) && { name: cleanName(rawName) }), // can't be changed later
        ...(listed && { listed: true }), // anyone signed in can find it, not just by its link; its creator can change this (setListed)
        createdBy: user.uid,
        creatorName: user.displayName ?? 'Player',
        closesAt: Math.round(serverNow() + hours * HOUR_MS),
        settings,
      }, { ...takePrepared(settings), recent: recentCountries() })
    })
  }

  /**
   * Places found ahead of time for a new challenge, while its settings are
   * still being chosen: { kind, places, taken }, with a promise for each
   * place, and the countries they're in, so none comes up twice.
   * Finding them takes a few seconds, and the lookups are free.
   */
  const nothingAhead = (kind = '') => ({ kind, places: [], taken: new Set() })
  let ahead = nothingAhead()
  // Rounds played since change which countries are left out.
  const kindOf = (region, movement) => `${region}:${movement}:${recentCountries()}`

  /** Starts finding places for a new challenge with these settings (the first few of a long one), unless enough are found or on their way. */
  function prepare({ rounds, region, movement }) {
    if (region === FAMOUS) return
    const kind = kindOf(region, movement)
    const wanted = Math.min(rounds, SEARCHES_AT_ONCE)
    // With more places than rounds, those kept could all be small countries: it starts again.
    if (ahead.kind !== kind || ahead.places.length > wanted) ahead = nothingAhead(kind)
    const { places, taken } = ahead
    const recent = recentCountries()
    while (places.length < wanted) {
      const place = findRandomPanorama(region, movement, { taken, recent, rounds: wanted })
      places.push(place)
      // One that fails is forgotten: the search is made again when the place is needed.
      place.catch(() => places.includes(place) && places.splice(places.indexOf(place), 1))
    }
  }

  /** Finds `rounds` places, several at once, starting with any `found` ahead of time (in the countries `taken`), leaving out the `recent` countries too, and calling `onEach` as each is found. */
  const findPlaces = async (rounds, region, movement, { found = [], taken = new Set(), recent, onEach = () => {} } = {}) => {
    // Famous places come from a list: no search, and no landmark twice.
    if (region === FAMOUS) return (await loadFamousPlaces()).pickFamousSet(rounds, { recent })
    const search = () => findRandomPanorama(region, movement, { taken, recent, rounds })
    const picked = []
    let next = 0
    const searchOn = async () => {
      while (next < rounds) {
        const i = next++
        try {
          const { panoId, lat, lng } = await (found[i]?.catch(search) ?? search())
          picked[i] = { panoId, lat, lng }
        } catch (e) {
          next = rounds // the others stop too
          throw e
        }
        onEach()
      }
    }
    await Promise.all(Array.from({ length: Math.min(rounds, SEARCHES_AT_ONCE) }, searchOn))
    return picked
  }

  /** The places found ahead for these settings, as { found, taken }. Each is used once, and any left over are dropped. */
  function takePrepared({ rounds, region, movement }) {
    const { kind, places, taken } = ahead
    if (kind !== kindOf(region, movement) || places.length > rounds) return {}
    ahead = nothingAhead()
    return { found: places, taken }
  }

  /**
   * Finds the places for a new challenge and saves it under a free code, or
   * under `codes` given (the daily's), and opens it. False if every code was taken.
   */
  async function saveNew(fields, { codes = Array.from({ length: 10 }, randomCode), created = true, locations, found, taken, recent } = {}) {
    const { rounds, region, movement } = fields.settings
    let done = 0
    if (!locations) busy.value = `Finding locations… 0 / ${rounds}`
    const picked = locations ?? await findPlaces(rounds, region, movement, {
      found,
      taken,
      recent,
      onEach: () => (busy.value = `Finding locations… ${++done} / ${rounds}`),
    })
    busy.value = 'Saving the challenge…'
    const data = { ...fields, createdAt: serverTimestamp(), locations: picked }
    for (const candidate of codes) {
      const result = await runTransaction(dbRef(getDb(), `challenges/${candidate}`), (current) =>
        current ? undefined : data,
      )
      if (result.committed) {
        code.value = candidate
        challenge.value = result.snapshot.val()
        justCreated.value = created
        push(challengePath(candidate))
        listChallenge(uid.value, candidate, closesAt.value)
        if (challenge.value.listed) listForEveryone(candidate, closesAt.value)
        subscribe()
        return true
      }
    }
    if (created) throw new Error('Could not save the challenge. Please try again.')
    return false
  }

  /**
   * Opens today's daily on a track, making it first if nobody has today. If
   * someone else saves it while this device is still finding places, theirs wins.
   */
  function openDaily(track = THE_DAILY) {
    const { settings } = TRACKS[track]
    if (code.value) unload()
    const turn = ++opening
    return withBusy('Opening the daily…', async () => {
      const user = await signIn()
      await latestVersion()
      watchServerTime()
      const day = dayIn(serverNow())
      const c = dailyCode(day, track)
      try {
        if ((await get(dbRef(getDb(), `challenges/${c}`))).exists()) return await load(c, turn)
        // Saved yesterday by whoever opened that day's daily, and readable by now.
        const ahead = (await get(dbRef(getDb(), `dailyAhead/${c}`)).catch(() => null))?.val()
        const fields = {
          name: dailyName(day, track), daily: day, createdBy: user.uid,
          closesAt: boardCloses(day), settings: { ...settings, scoring: newScoring(settings) },
        }
        if (!ahead) busy.value = 'Finding locations…'
        const recent = ahead ? [] : await dailyCountriesBefore(day, track)
        if (!(await saveNew(fields, { codes: [c], created: false, locations: ahead?.locations, recent }))) await load(c, turn)
      } finally {
        prepareTomorrow(user.uid)
      }
    })
  }

  /** The countries of a track's last days, which its next one leaves out. */
  const dailyCountriesBefore = (day, track) =>
    countriesBefore(day, TRACKS[track].settings.rounds, async (before) => (await get(dbRef(getDb(), `challenges/${dailyCode(before, track)}/locations`))).val())

  /**
   * Finds the places of tomorrow's dailies, on every track, in the background and saves them, hidden
   * until tomorrow starts somewhere (see database.rules.json), so nobody
   * waits for them. Once a day: if they're ready, nothing happens.
   */
  const preparing = new Set()
  async function prepareTomorrow(uid) {
    const day = nextDay(dayIn(serverNow()))
    for (const track of TRACK_IDS) await prepareDaily(uid, day, track) // one after another, to go easy on the lookups
  }
  async function prepareDaily(uid, day, track) {
    const c = dailyCode(day, track)
    if (preparing.has(c)) return
    preparing.add(c)
    try {
      if ((await get(dbRef(getDb(), `dailyAhead/${c}/ready`))).val()) return
      const { rounds, region, movement } = TRACKS[track].settings
      const locations = await findPlaces(rounds, region, movement, { recent: await dailyCountriesBefore(day, track) })
      await set(dbRef(getDb(), `dailyAhead/${c}`), { createdBy: uid, opensAt: dayStarts(day), locations, ready: true })
    } catch {
      preparing.delete(c) // someone else got there first, or no connection: tried again next time
    }
  }

  /** Leaves the "challenge created" screen for the intro, ready to play it yourself. */
  function dismissCreated() {
    justCreated.value = false
  }

  /** When the clock of a round opened now starts. */
  const startsAt = () => Math.round(serverNow()) + startDelay(settings.value)

  /** Starts (or carries on) under the player's Google name and photo; nobody can type a name. */
  function start() {
    if (usesPlaces(settings.value)) preparePlaces(settings.value.region)
    return withBusy('Starting…', async () => {
      const user = await signIn()
      const who = { name: user.displayName ?? 'Player', photoURL: googlePhoto(user.photoURL) || null }
      if (myResult.value) {
        await update(myRef(), { ...who, roundStartedAt: startsAt() })
        saveCheck(roundIndex.value, { startedAt: serverTimestamp() })
        return
      }
      await latestVersion()
      await update(myRef(), {
        ...who,
        startedAt: serverTimestamp(),
        total: 0,
        device: deviceOf(), // where the game started, for the admin page
        roundStartedAt: startsAt(),
      })
      saveCheck(0, { startedAt: serverTimestamp() })
      listChallenge(uid.value, code.value, closesAt.value)
      count({ [zoneKey()]: 1 }) // a daily total, not saved with the player
    })
  }

  /** Saves this round's guess ({ lat, lng }) or a timeout (null, worth 0 points). */
  async function submitGuess(guess) {
    const index = roundIndex.value
    const location = locations.value[index]
    if (view.value !== 'playing' || !location) return
    const id = roundId(index)
    const away = awayFrom(id)
    if (location.place) loadFamousPlaces().then((famous) => famous.rememberSeen([location.place])).catch(() => {})
    let entry = { timedOut: true, score: 0 }
    if (guess) {
      const seconds = (serverNow() - (myResult.value?.roundStartedAt ?? serverNow())) / 1000
      entry = { lat: guess.lat, lng: guess.lng, ...(await judgeGuess(guess, location, settings.value, seconds)) }
      if (view.value !== 'playing' || roundIndex.value !== index) return // already saved, or left
    }
    try {
      await update(myRef(), {
        [`rounds/${index}`]: entry,
        total: (myResult.value?.total ?? 0) + entry.score,
        ...(settings.value.rounds > LONG_GAME && { played: index + 1 }),
        roundStartedAt: null,
      })
      rememberCountry(location, settings.value.region)
      forgetAway(id)
      saveCheck(index, { guessedAt: serverTimestamp(), ...away })
    } catch (e) {
      error.value = closed.value ? 'This challenge has closed.' : e.message
    }
  }

  async function nextRound() {
    try {
      if (allRoundsPlayed.value) {
        await update(myRef(), { finishedAt: serverTimestamp() })
        justFinished.value = true
      } else {
        const index = roundIndex.value
        await update(myRef(), { roundStartedAt: startsAt() })
        saveCheck(index, { startedAt: serverTimestamp() })
      }
    } catch (e) {
      error.value = closed.value ? 'This challenge has closed.' : e.message
    }
  }

  // Signing out leaves the challenge; signing in opens one waiting from a shared link.
  watch(currentUser, (user, before) => {
    if (!user && before && code.value) close()
    if (user && pendingCode.value) {
      error.value = ''
      open(pendingCode.value)
    }
  })

  return {
    code, uid, pendingCode, challenge, now, busy, error, justCreated, justFinished, players,
    active, name, creator, listed, isDaily, daily, settings, locations, closesAt, closed, dayOver, playBy, cutOff, myResult, myRounds, finished, roundIndex, allRoundsPlayed,
    maxScore, view, standings, stillPlaying,
    serverNow, roundId, open, openDaily, prepare, create, dismissCreated, start, submitGuess, nextRound, close, unload,
    firebaseConfigured,
  }
})
