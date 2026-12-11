import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { findRandomPanorama } from '../lib/randomPanorama'
import { haversineKm, scoreForDistance, MISSED_ROUND_KM } from '../lib/geo'

// Best = lowest total km. New key so old points-based scores are ignored.
const BEST_KEY = 'pinpoint-roam:best-km'

export const useGameStore = defineStore('game', () => {
  // 'menu' | 'playing' | 'result' | 'summary'
  const phase = ref('menu')
  const settings = ref({ rounds: 5, timeLimit: 0, region: 'world', player: '' })
  const rounds = ref([])
  const currentIndex = ref(0)
  const loading = ref(false)
  const error = ref('')
  const bestScores = ref(JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}'))

  // Prefetch the next location while the player is looking at results.
  let nextLocationPromise = null

  const currentRound = computed(() => rounds.value[currentIndex.value])
  const totalScore = computed(() => rounds.value.reduce((s, r) => s + (r.score ?? 0), 0))
  const isLastRound = computed(() => currentIndex.value >= settings.value.rounds - 1)
  const bestKey = computed(() => `${settings.value.region}:${settings.value.rounds}`)
  const bestScore = computed(() => bestScores.value[bestKey.value] ?? null)

  function prefetchNext() {
    nextLocationPromise = findRandomPanorama(settings.value.region)
    nextLocationPromise.catch(() => {}) // surfaced when awaited
  }

  async function beginRound() {
    loading.value = true
    error.value = ''
    try {
      const location = await (nextLocationPromise ?? findRandomPanorama(settings.value.region))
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
    await beginRound()
  }

  /** Records a guess ({ lat, lng }) or a timeout (null) for the current round. */
  function submitGuess(guess) {
    const round = currentRound.value
    if (!round || phase.value !== 'playing') return
    round.guess = guess
    round.distanceKm = guess ? haversineKm(guess, round.location) : null
    round.score = guess ? scoreForDistance(round.distanceKm) : MISSED_ROUND_KM
    phase.value = 'result'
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
    if (bestScore.value == null || totalScore.value < bestScore.value) {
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
    currentRound, totalScore, isLastRound, bestScore,
    startGame, submitGuess, nextRound, reset,
  }
})
