import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { findRandomPanorama } from '../lib/randomPanorama'
import { DISTANCE_SCALE_KM, distancePower, distanceScale, hasLatitudeBonus, judgeGuess, maxRoundScore, newScoring, usesPlaces } from '../lib/geo'
import { preparePlaces } from '../lib/places'
import { MOVE, MOVEMENTS, speedCounts, startDelay } from '../lib/movement'
import { latestVersion, takeDraft } from '../lib/newVersion'
import { REGIONS } from '../lib/regions'
import { count, countGame, countPick, countRound } from '../lib/usage'
import { recordFinish, recordGame, recordRound, resumeRecord } from '../lib/playerGames'
import { randomCode } from '../lib/codes'
import { playedSince, recentCountries, rememberCountry } from '../lib/recentCountries'
import { deleteGame, loadGame, saveGame } from '../lib/savedGames'
import { FAMOUS, loadFamousPlaces } from '../lib/famous'
import { dailyGame, dayIn, nextMidnight, THE_DAILY } from '../lib/daily'
import { soloSettings } from '../lib/soloDaily'
import { useSoloDailyStore } from './soloDaily'

const BEST_KEY = 'pinpoint-roam:best'

/** The choices made before the page reloaded for a new version, unless that has dropped one of them. */
function singleDraft() {
  const { region, movement, rounds, timeLimit, speed } = takeDraft('single') ?? {}
  return region in REGIONS && movement in MOVEMENTS ? { region, movement, rounds, timeLimit, speed } : {}
}

export const useGameStore = defineStore('game', () => {
  // 'menu' | 'playing' | 'result' | 'summary'
  const phase = ref('menu')
  /** Names the game in the address bar and in this browser's storage. */
  const code = ref('')
  const solo = useSoloDailyStore()
  /** The day, if this is "your daily"; otherwise ''. */
  const daily = ref('')
  /** Which of its tracks. Only means something while `daily` is set. */
  const track = ref(THE_DAILY)
  let places = [] // the daily's, one a round
  let usual = null // the settings from before the daily, for the start screen
  let record = null // its record in the database, for signed-in players
  const chosen = { rounds: 5, timeLimit: 300, speed: false, region: 'world', movement: MOVE, ...singleDraft() }
  const settings = ref({ ...chosen, scoring: newScoring(chosen) })
  const rounds = ref([])
  const currentIndex = ref(0)
  const loading = ref(false)
  const error = ref('')
  const bestScores = ref(JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}'))

  /**
   * A place found ahead of time, so nobody waits for one: { kind, promise }.
   * Finding one for a Move around round takes a couple of seconds (see
   * stretch.js), so the search starts as early as the settings are known: on
   * the start screen, during each round for the next, and on the summary for
   * "Play again". The lookups are free.
   */
  let ahead = null
  const kindOf = ({ region, movement }) => `${region}:${movement}`

  const currentRound = computed(() => rounds.value[currentIndex.value])
  const totalScore = computed(() => rounds.value.reduce((s, r) => s + (r.score ?? 0), 0))
  const maxScore = computed(() => settings.value.rounds * maxRoundScore(settings.value))
  const isLastRound = computed(() => currentIndex.value >= settings.value.rounds - 1)
  // Games with different rules keep their own best, so it's always a fair comparison.
  const bestKey = computed(() => {
    const { region, rounds, movement, timeLimit } = settings.value
    // The scoring version that last changed this kind of game.
    const rules = hasLatitudeBonus(settings.value) ? 5 : 4
    // What speed takes off by the buzzer has changed (see speedLoss), and each change starts a new best.
    // From scoring 8 the time limit can change the points, so each limit has its own best. The usual one changes nothing.
    // Scoring 15 changed long rounds again.
    const timed = distanceScale(settings.value) === DISTANCE_SCALE_KM ? '' : `:time${distancePower(settings.value) === 1 ? 8 : 15}:${timeLimit}`
    const changed = [13, 11, 9].find((version) => settings.value.scoring >= version) ?? 7
    const speed = speedCounts(settings.value) ? `:speed${changed}` : ''
    return `${region}:${rounds}:${movement}:${rules}${speed}${timed}`
  })
  const bestScore = computed(() => bestScores.value[bestKey.value] ?? 0)

  /** Saves the game as it stands, to carry on after a reload. `more` is `pausedAfter`, when it's being paused. */
  function save(more) {
    saveGame(code.value, {
      phase: phase.value,
      daily: daily.value,
      settings: settings.value,
      rounds: rounds.value.map(({ judging, ...r }) => r),
      record,
      ...more,
    })
  }

  /** Carries on with a game saved in this browser. After a reload the clock has kept running; a paused game's starts again where it stopped. False if there's no such game. */
  function resumeGame(saved) {
    const game = loadGame(saved)
    if (!game) return false
    code.value = saved
    settings.value = game.settings
    rounds.value = game.rounds
    const paused = game.pausedAfter != null
    if (paused) rounds.value.at(-1).startedAt = Date.now() - game.pausedAfter
    currentIndex.value = game.rounds.length - 1
    phase.value = game.phase
    record = game.record
    if (paused) save()
    resumeRecord(record)
    // The reload may have cut off the last round's update, and a game can't be closed without it.
    recordRound(rounds.value.filter((r) => r.score != null).length, totalScore.value)
    if (usesPlaces(settings.value)) preparePlaces(settings.value.region)
    ahead = null // one found on the start screen didn't know this game's countries
    if (!isLastRound.value) lookAhead(settings.value)
    return true
  }

  /** The countries of the game being played, which its next rounds leave out (see findRandomPanorama). */
  const countriesPlayed = () =>
    new Set(['playing', 'result'].includes(phase.value) ? rounds.value.map((r) => r.location.country).filter(Boolean) : [])

  /** Looks for a place. A famous place is never one this game has already been to. */
  function search({ region, movement, rounds: length }) {
    const recent = recentCountries()
    if (region !== FAMOUS) return findRandomPanorama(region, movement, { taken: countriesPlayed(), recent, rounds: length })
    const avoid = rounds.value.map((r) => r.location.place).filter(Boolean)
    return findRandomPanorama(region, movement, { avoid, recent, rounds: length })
  }

  /** Starts looking for a place for games with these settings, unless one is already found or on its way. */
  function lookAhead(wanted) {
    const kind = kindOf(wanted)
    if (ahead?.kind === kind) return
    const promise = search(wanted)
    ahead = { kind, promise }
    // One that fails is forgotten: the search is made again when the place is needed.
    promise.catch(() => ahead?.promise === promise && (ahead = null))
  }

  /** The place found ahead for these settings, or a new search for one. Each place is used once. */
  async function nextPlace(wanted) {
    const found = ahead?.kind === kindOf(wanted) ? ahead.promise : null
    ahead = null
    const place = await found?.catch(() => null)
    // One found before this game may be in a country that another game has been to since. One found during it can't be.
    const again = phase.value !== 'result' && ['world', FAMOUS].includes(wanted.region) && place && (await playedSince(place))
    return place && !again ? place : search(wanted)
  }

  // Counts up with every search, and when the player leaves, so a search that ends after that is dropped.
  let looking = 0

  /** Finds the next place to play. Null if that failed (`error` says why), or the player left or started over meanwhile. */
  async function locate(wanted) {
    const turn = ++looking
    loading.value = true
    error.value = ''
    try {
      const location = await nextPlace(wanted)
      return turn === looking ? location : null
    } catch (e) {
      if (turn === looking) error.value = e.message
      return null
    } finally {
      if (turn === looking) loading.value = false
    }
  }

  /** Starts a round at a place. */
  function beginRound(location) {
    rounds.value.push({ location, guess: null, distanceKm: null, score: null, startedAt: Date.now() + startDelay(settings.value) })
    if (location.place) loadFamousPlaces().then((famous) => famous.rememberSeen([location.place])).catch(() => {})
    currentIndex.value = rounds.value.length - 1
    phase.value = 'playing'
    save()
    if (!isLastRound.value && !daily.value) lookAhead(settings.value)
  }

  /** Starts a new game. Until its first place is found, whatever was on screen (the menu, or a finished game) stays. */
  async function startGame(options = {}) {
    const turn = ++looking
    loading.value = true
    await latestVersion({ single: { ...settings.value, ...options } })
    if (turn !== looking) return
    if (daily.value) leaveDaily()
    const wanted = { ...settings.value, ...options }
    wanted.scoring = newScoring(wanted)
    const location = await locate(wanted)
    if (!location) return
    settings.value = wanted
    code.value = randomCode()
    record = null
    rounds.value = []
    currentIndex.value = 0
    if (usesPlaces(settings.value)) preparePlaces(settings.value.region)
    beginRound(location)
    countGame(settings.value)
    record = recordGame(settings.value)
    save()
  }

  let midnight // the timer that ends the daily
  function endAtMidnight() {
    clearTimeout(midnight)
    midnight = setTimeout(() => dailyOver() || (daily.value && endAtMidnight()), nextMidnight() - Date.now())
  }
  /** Midnight is a hard stop: a daily that isn't finished by then closes. True if it just did. */
  function dailyOver() {
    const played = rounds.value.filter((r) => r.score != null).length
    if (!daily.value || daily.value >= dayIn() || played >= settings.value.rounds) return false
    leaveDaily()
    toMenu()
    error.value = "It's past midnight, so yesterday's daily is over."
    return true
  }

  function leaveDaily() {
    clearTimeout(midnight)
    daily.value = ''
    settings.value = usual ?? settings.value
    usual = null
  }

  /**
   * Opens a track of "your daily": starts it, carries on where any of your devices left
   * it, or shows today's result once it's done, as the database has it. With
   * `resume` (a reload) it won't start one. True if there's something to show.
   */
  async function startDaily(wantedTrack, { resume = false, day = dayIn() } = {}) {
    const turn = ++looking
    loading.value = true
    error.value = ''
    try {
      if (!resume) await latestVersion()
      await pausing // left a moment ago
      if (turn !== looking) return false
      const result = await solo.resultOf(day, wantedTrack)
      if (turn !== looking || (!result && resume)) return false
      const wanted = soloSettings(wantedTrack, result)
      const locations = await solo.placesOf(day, wantedTrack)
      if (turn !== looking) return false
      const startedAt = Date.now()
      if (!result) {
        await solo.start(day, wantedTrack, startedAt, wanted).catch(() => {
          throw new Error("Couldn't start your daily. Please try again.")
        })
        if (turn !== looking) return false
      }
      if (!daily.value) usual = settings.value
      daily.value = day
      track.value = wantedTrack
      endAtMidnight()
      places = locations
      code.value = dailyGame(wantedTrack)
      settings.value = wanted
      rounds.value = Object.values(result?.rounds ?? {}).map(({ lat, lng, timedOut, ...r }, i) => ({
        ...r, location: places[i], guess: timedOut ? null : { lat, lng }, distanceKm: r.distanceKm ?? null, startedAt: 0,
      }))
      const paused = result?.pausedAfter != null
      const running = paused ? startedAt - result.pausedAfter : result ? result.roundStartedAt : startedAt
      const done = rounds.value.length >= wanted.rounds
      if (!done && running) rounds.value.push({ location: places[rounds.value.length], guess: null, distanceKm: null, score: null, startedAt: running })
      currentIndex.value = rounds.value.length - 1
      phase.value = done ? 'summary' : running ? 'playing' : 'result'
      if (!result) {
        countGame(settings.value)
        record = recordGame(settings.value)
      } else {
        const saved = loadGame(code.value) // this browser's part in it
        record = saved?.daily === day ? saved.record : null
        resumeRecord(record)
        if (done && !result.finishedAt) finishGame() // closed on the last result
      }
      if (!done) save()
      if (paused && !done) solo.save(day, wantedTrack, { roundStartedAt: running, pausedAfter: null }).catch(() => {})
      solo.prepareTomorrow()
      return true
    } catch (e) {
      if (turn === looking) error.value = e.message
      return false
    } finally {
      if (turn === looking) loading.value = false
    }
  }

  /** Saves part of the daily. Refused means another device got further: show what the database has. */
  function saveDaily(values) {
    const [day, on] = [daily.value, track.value]
    solo.save(day, on, values).catch(() => daily.value === day && track.value === on && startDaily(on, { resume: true, day }))
  }

  /** Records a guess ({ lat, lng }) or a timeout (null) for the current round. */
  async function submitGuess(guess) {
    if (dailyOver()) return // the timer may not run while the device sleeps
    const round = currentRound.value
    if (!round || round.judging || phase.value !== 'playing') return
    round.judging = true // one guess per round, even while this one is being scored
    const seconds = (Date.now() - round.startedAt) / 1000
    const result = guess
      ? await judgeGuess(guess, round.location, settings.value, seconds)
      : { distanceKm: null, score: 0 }
    if (currentRound.value !== round) return // left the game meanwhile
    Object.assign(round, { guess }, result)
    phase.value = 'result'
    save()
    if (daily.value) {
      saveDaily({
        [`rounds/${currentIndex.value}`]: guess ? { lat: guess.lat, lng: guess.lng, ...result } : { timedOut: true, score: 0 },
        total: totalScore.value,
        roundStartedAt: null,
        pausedAfter: null, // paused on another device meanwhile
      })
    }
    rememberCountry(round.location, settings.value.region)
    countRound(settings.value, round.score)
    if (!daily.value) countPick(settings.value, round.location) // the daily's places are saved
    recordRound(rounds.value.length, totalScore.value)
    if (!isLastRound.value && !daily.value) lookAhead(settings.value) // already under way, unless it failed
  }

  async function nextRound() {
    if (dailyOver()) return
    if (isLastRound.value) {
      finishGame()
      return
    }
    if (daily.value) {
      beginRound(places[rounds.value.length])
      saveDaily({ roundStartedAt: currentRound.value.startedAt })
      return
    }
    const location = await locate(settings.value)
    if (location) beginRound(location)
  }

  /** After a place couldn't be found: looks again, for the next round or for the new game that was asked for. */
  const tryAgain = () => (daily.value ? startDaily(track.value, { day: daily.value }) : phase.value === 'result' ? nextRound() : startGame())

  function finishGame() {
    phase.value = 'summary'
    deleteGame(code.value)
    count({ finished: 1 })
    recordFinish()
    if (daily.value) return void solo.finish(daily.value, track.value).catch(() => {})
    if (totalScore.value > bestScore.value) {
      bestScores.value = { ...bestScores.value, [bestKey.value]: totalScore.value }
      localStorage.setItem(BEST_KEY, JSON.stringify(bestScores.value))
    }
    lookAhead(settings.value) // for "Play again"
  }

  let pausing = null // the daily's pause, while it's being saved

  /** Stops the daily's clock, unless another device has already got further than this one. */
  async function pauseDaily(day, on, startedAt) {
    const pausedAfter = Date.now() - startedAt
    try {
      const result = await solo.resultOf(day, on)
      if (result?.roundStartedAt === startedAt) await solo.save(day, on, { roundStartedAt: null, pausedAfter })
    } catch {
      // Not saved: the clock keeps running.
    }
  }

  /** Leaves the game. One that isn't over is paused, to carry on with later. */
  function reset() {
    const { startedAt } = currentRound.value ?? {}
    const playing = phase.value === 'playing'
    if (daily.value) {
      if (playing) pausing = pauseDaily(daily.value, track.value, startedAt)
      leaveDaily()
    } else if (playing || phase.value === 'result') save({ pausedAfter: playing ? Date.now() - startedAt : 0 })
    toMenu()
  }

  function toMenu() {
    phase.value = 'menu'
    rounds.value = []
    currentIndex.value = 0
    error.value = ''
    looking++
    loading.value = false
  }

  /** What leaving asks first. */
  const exitQuestion = computed(() => {
    const clock = phase.value === 'playing' && settings.value.timeLimit ? 'The clock stops, and you' : 'You'
    return daily.value
      ? `Exit your daily? ${clock} can carry on later today.`
      : `Exit this game? ${clock} can carry on from the Single player tab, in this browser, for a week.`
  })

  return {
    daily, track, startDaily, exitQuestion,
    phase, code, settings, rounds, currentIndex, loading, error,
    currentRound, totalScore, maxScore, isLastRound, bestScore,
    prepare: lookAhead, startGame, resumeGame, submitGuess, nextRound, tryAgain, reset,
  }
})
