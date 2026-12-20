import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { findRandomPanorama } from '../lib/randomPanorama'
import { hasLatitudeBonus, judgeGuess, maxRoundScore, SCORING_VERSION, usesPlaces } from '../lib/geo'
import { preparePlaces } from '../lib/places'
import { MOVE, speedCounts } from '../lib/movement'
import { count, countGame, countRound } from '../lib/usage'
import { recordFinish, recordGame, recordRound, resumeRecord } from '../lib/playerGames'
import { randomCode } from '../lib/codes'
import { deleteGame, loadGame, saveGame } from '../lib/savedGames'

const BEST_KEY = 'pinpoint-roam:best'

export const useGameStore = defineStore('game', () => {
  // 'menu' | 'playing' | 'result' | 'summary'
  const phase = ref('menu')
  /** Names the game in the address bar and in this browser's storage. */
  const code = ref('')
  let record = null // its record in the database, for signed-in players
  const settings = ref({ rounds: 5, timeLimit: 300, speed: false, region: 'world', movement: MOVE, scoring: SCORING_VERSION })
  const rounds = ref([])
  const currentIndex = ref(0)
  const loading = ref(false)
  const error = ref('')
  const bestScores = ref(JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}'))

  // Prefetch the next location while the player is looking at results.
  let nextLocationPromise = null

  const currentRound = computed(() => rounds.value[currentIndex.value])
  const totalScore = computed(() => rounds.value.reduce((s, r) => s + (r.score ?? 0), 0))
  const maxScore = computed(() => settings.value.rounds * maxRoundScore(settings.value))
  const isLastRound = computed(() => currentIndex.value >= settings.value.rounds - 1)
  // Games with different rules keep their own best, so it's always a fair comparison.
  const bestKey = computed(() => {
    const { region, rounds, movement } = settings.value
    // The scoring version that last changed this kind of game.
    const rules = hasLatitudeBonus(settings.value) ? 5 : 4
    return `${region}:${rounds}:${movement}:${rules}${speedCounts(settings.value) ? ':speed' : ''}`
  })
  const bestScore = computed(() => bestScores.value[bestKey.value] ?? 0)

  /** Saves the game as it stands, to carry on after a reload. */
  function save() {
    saveGame(code.value, {
      phase: phase.value,
      settings: settings.value,
      rounds: rounds.value.map(({ judging, ...r }) => r),
      record,
    })
  }

  /** Carries on with a game saved in this browser. The clock has kept running. False if there's no such game. */
  function resumeGame(saved) {
    const game = loadGame(saved)
    if (!game) return false
    code.value = saved
    settings.value = game.settings
    rounds.value = game.rounds
    currentIndex.value = game.rounds.length - 1
    phase.value = game.phase
    record = game.record
    resumeRecord(record)
    // The reload may have cut off the last round's update, and a game can't be closed without it.
    recordRound(rounds.value.filter((r) => r.score != null).length, totalScore.value)
    if (usesPlaces(settings.value)) preparePlaces(settings.value.region)
    nextLocationPromise = null
    if (phase.value === 'result' && !isLastRound.value) prefetchNext()
    return true
  }

  function prefetchNext() {
    nextLocationPromise = findRandomPanorama(settings.value.region, settings.value.movement)
    nextLocationPromise.catch(() => {}) // surfaced when awaited
  }

  // Counts up with every search, and when the player leaves, so a search that ends after that is dropped.
  let looking = 0

  /** Finds the next place to play. Null if that failed (`error` says why), or the player left or started over meanwhile. */
  async function locate({ region, movement }) {
    const turn = ++looking
    loading.value = true
    error.value = ''
    try {
      const location = await (nextLocationPromise ?? findRandomPanorama(region, movement))
      return turn === looking ? location : null
    } catch (e) {
      if (turn === looking) error.value = e.message
      return null
    } finally {
      if (turn === looking) {
        nextLocationPromise = null
        loading.value = false
      }
    }
  }

  /** Starts a round at a place. */
  function beginRound(location) {
    rounds.value.push({ location, guess: null, distanceKm: null, score: null, startedAt: Date.now() })
    currentIndex.value = rounds.value.length - 1
    phase.value = 'playing'
    save()
  }

  /** Starts a new game. Until its first place is found, whatever was on screen (the menu, or a finished game) stays. */
  async function startGame(options = {}) {
    const wanted = { ...settings.value, ...options, scoring: SCORING_VERSION }
    nextLocationPromise = null
    const location = await locate(wanted)
    if (!location) return
    settings.value = wanted
    code.value = randomCode()
    record = null
    rounds.value = []
    if (usesPlaces(settings.value)) preparePlaces(settings.value.region)
    beginRound(location)
    countGame(settings.value)
    record = recordGame(settings.value)
    save()
  }

  /** Records a guess ({ lat, lng }) or a timeout (null) for the current round. */
  async function submitGuess(guess) {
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
    countRound(settings.value, round.score)
    recordRound(rounds.value.length, totalScore.value)
    if (!isLastRound.value) prefetchNext()
  }

  async function nextRound() {
    if (isLastRound.value) {
      finishGame()
      return
    }
    const location = await locate(settings.value)
    if (location) beginRound(location)
  }

  /** After a place couldn't be found: looks again, for the next round or for the new game that was asked for. */
  const tryAgain = () => (phase.value === 'result' ? nextRound() : startGame())

  function finishGame() {
    phase.value = 'summary'
    deleteGame(code.value)
    count({ finished: 1 })
    recordFinish()
    if (totalScore.value > bestScore.value) {
      bestScores.value = { ...bestScores.value, [bestKey.value]: totalScore.value }
      localStorage.setItem(BEST_KEY, JSON.stringify(bestScores.value))
    }
  }

  /** Leaves the game for good. */
  function reset() {
    deleteGame(code.value)
    phase.value = 'menu'
    rounds.value = []
    currentIndex.value = 0
    error.value = ''
    nextLocationPromise = null
    looking++
    loading.value = false
  }

  return {
    phase, code, settings, rounds, currentIndex, loading, error,
    currentRound, totalScore, maxScore, isLastRound, bestScore,
    startGame, resumeGame, submitGuess, nextRound, tryAgain, reset,
  }
})
