<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useGameStore } from '../stores/game'
import StreetView from './StreetView.vue'
import GuessMap from './GuessMap.vue'
import { formatDistance } from '../lib/geo'

const game = useGameStore()
const streetView = ref(null)
const now = ref(Date.now())
let timer

const remaining = computed(() => {
  if (!game.settings.timeLimit) return null
  const elapsed = (now.value - game.currentRound.startedAt) / 1000
  return Math.max(0, Math.ceil(game.settings.timeLimit - elapsed))
})

onMounted(() => {
  if (!game.settings.timeLimit) return
  timer = setInterval(() => {
    now.value = Date.now()
    if (remaining.value === 0) {
      clearInterval(timer)
      game.submitGuess(null)
    }
  }, 250)
})
onUnmounted(() => clearInterval(timer))

const clock = computed(() => {
  const s = remaining.value
  return s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})
</script>

<template>
  <div class="play">
    <StreetView ref="streetView" :pano-id="game.currentRound.location.panoId" />
    <header class="hud">
      <span>Round {{ game.currentIndex + 1 }} / {{ game.settings.rounds }}</span>
      <span>Total {{ formatDistance(game.totalScore) }}</span>
      <span v-if="clock" :class="{ urgent: remaining <= 10 }">⏱ {{ clock }}</span>
    </header>
    <button class="btn return-btn" title="Return to start" @click="streetView?.returnToStart()">⟲ Start point</button>
    <GuessMap @guess="game.submitGuess" />
  </div>
</template>
