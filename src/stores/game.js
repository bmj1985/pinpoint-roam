import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { findRandomPanorama } from '../lib/randomPanorama'
import { hasLatitudeBonus, judgeGuess, maxRoundScore, SCORING_VERSION, usesPlaces } from '../lib/geo'
import { preparePlaces } from '../lib/places'
import { MOVE, speedCounts } from '../lib/movement'
import { count, countGame, countRound } from '../lib/usage'
import { recordFinish, recordGame, recordRound } from '../lib/playerGames'

const BEST_KEY = 'pinpoint-roam:best'

export const useGameStore = defineStore('game', () => {
  // 'menu' | 'playing' | 'result' | 'summary'
  const phase = ref('menu')
  const settings = ref({ rounds: 5, timeLimit: 0, speed: false, region: 'world', movement: MOVE, scoring: SCORING_VERSION })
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

  function prefetchNext() {
    nextLocationPromise = findRandomPanorama(settings.value.region, settings.value.movement)
    nextLocationPromise.catch(() => {}) // surfaced when awaited
  }

  async function beginRound() {
    loading.value = true
    error.value = ''
    try {
      const location = await (nextLocationPromise ?? findRandomPanorama(settings.value.region, settings.value.movement))
      nextLocationPromise = null
      rounds.value.push({ location, guess: null, distanceKm: null, score: null, startedAt: Date.now() })
      currentIndex.value = rounds.value.length - 1
      phase.value = 'playing'
    } catch (e) {
      nextLocationPromise = null
      error.value = e.message
    } finally {
      loading.value = false
    }
  }

  async function startGame(options = {}) {
    settings.value = { ...settings.value, ...options }
    rounds.value = []
    currentIndex.value = 0
    nextLocationPromise = null
    if (usesPlaces(settings.value)) preparePlaces(settings.value.region)
    await beginRound()
    if (error.value) return
    countGame(settings.value)
    recordGame(settings.value)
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
    countRound(settings.value, round.score)
    recordRound(rounds.value.length, totalScore.value)
    if (!isLastRound.value) prefetchNext()
  }

  async function nextRound() {
    if (isLastRound.value) {
      finishGame()
      return
    }
    await beginRound()
  }

  function finishGame() {
    phase.value = 'summary'
    count({ finished: 1 })
    recordFinish()
    if (totalScore.value > bestScore.value) {
      bestScores.value = { ...bestScores.value, [bestKey.value]: totalScore.value }
      localStorage.setItem(BEST_KEY, JSON.stringify(bestScores.value))
    }
  }

  function reset() {
    phase.value = 'menu'
    rounds.value = []
    currentIndex.value = 0
    error.value = ''
    nextLocationPromise = null
  }

  return {
    phase, settings, rounds, currentIndex, loading, error,
    currentRound, totalScore, maxScore, isLastRound, bestScore,
    startGame, submitGuess, nextRound, reset,
  }
})
