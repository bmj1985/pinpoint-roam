<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useGameStore } from '../stores/game'
import StreetView from './StreetView.vue'
import GuessMap from './GuessMap.vue'
import PointsLeft from './PointsLeft.vue'
import RoundCountdown from './RoundCountdown.vue'
import { NO_MOVE, roundClock, speedCounts } from '../lib/movement'
import { ui } from '../lib/ui'

const game = useGameStore()
const streetView = ref(null)
const now = ref(Date.now())
/** The pin on the guess map, if any, not yet sent with Guess. */
const pin = ref(null)
let timer

const clock = computed(() => roundClock(game.settings, (now.value - game.currentRound.startedAt) / 1000))

onMounted(() => {
  if (!game.settings.timeLimit) return
  timer = setInterval(() => {
    now.value = Date.now()
    if (clock.value.over) {
      clearInterval(timer)
      game.submitGuess(pin.value) // a pin that's down counts, even without pressing Guess
    }
  }, 250)
})
onUnmounted(() => clearInterval(timer))

function exitGame() {
  if (window.confirm(game.exitQuestion)) game.reset()
}
</script>

<template>
  <div :class="ui.play">
    <RoundCountdown v-if="clock?.countdown" :left="clock.countdown" :settings="game.settings" />
    <StreetView ref="streetView" :location="game.currentRound.location" :movement="game.settings.movement" />
    <header :class="ui.hud">
      <span>Round {{ game.currentIndex + 1 }} / {{ game.settings.rounds }}</span>
      <span>Score {{ game.totalScore.toLocaleString() }}</span>
      <span v-if="clock?.freeLook" class="text-brand">👀 Free look {{ clock.text }}</span>
      <span v-else-if="clock" :class="{ 'text-urgent': clock.urgent }">⏱ {{ clock.text }}</span>
      <PointsLeft v-if="speedCounts(game.settings)" :settings="game.settings" :started-at="game.currentRound.startedAt" />
    </header>
    <button v-if="game.settings.movement !== NO_MOVE" :class="ui.returnBtn" title="Return to start" @click="streetView?.returnToStart()">⟲<span class="compact:hidden"> Start point</span></button>
    <button :class="ui.exitBtn" title="Exit game" @click="exitGame">✕<span class="compact:hidden"> Exit</span></button>
    <GuessMap @pin="pin = $event" :region="game.settings.region" :movement="game.settings.movement" :spots="[game.currentRound.location]" @guess="game.submitGuess">
      <template v-if="clock" #clock>
        <span v-if="clock.freeLook" class="text-brand">👀 Free look {{ clock.text }}</span>
        <span v-else :class="{ 'text-urgent': clock.urgent }">⏱ {{ clock.text }}</span>
        <PointsLeft v-if="speedCounts(game.settings)" inline :settings="game.settings" :started-at="game.currentRound.startedAt" />
      </template>
    </GuessMap>
  </div>
</template>
