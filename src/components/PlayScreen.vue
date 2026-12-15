<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useGameStore } from '../stores/game'
import StreetView from './StreetView.vue'
import GuessMap from './GuessMap.vue'
import { ui } from '../lib/ui'

const game = useGameStore()
const streetView = ref(null)
const now = ref(Date.now())
/** The pin on the guess map, if any, not yet sent with Guess. */
const pin = ref(null)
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
      game.submitGuess(pin.value) // a pin that's down counts, even without pressing Guess
    }
  }, 250)
})
onUnmounted(() => clearInterval(timer))

function exitGame() {
  if (window.confirm('Exit this game? Your progress will be lost.')) game.reset()
}

const clock = computed(() => {
  const s = remaining.value
  return s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})
</script>

<template>
  <div :class="ui.play">
    <StreetView ref="streetView" :pano-id="game.currentRound.location.panoId" />
    <header :class="ui.hud">
      <span>Round {{ game.currentIndex + 1 }} / {{ game.settings.rounds }}</span>
      <span>Score {{ game.totalScore.toLocaleString() }}</span>
      <span v-if="clock" :class="{ 'text-urgent': remaining <= 10 }">⏱ {{ clock }}</span>
    </header>
    <button :class="ui.returnBtn" title="Return to start" @click="streetView?.returnToStart()">⟲<span class="compact:hidden"> Start point</span></button>
    <button :class="ui.exitBtn" title="Exit game" @click="exitGame">✕<span class="compact:hidden"> Exit</span></button>
    <GuessMap @pin="pin = $event" :region="game.settings.region" @guess="game.submitGuess" />
  </div>
</template>
