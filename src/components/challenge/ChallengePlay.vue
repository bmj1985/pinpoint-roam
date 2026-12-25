<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import StreetView from '../StreetView.vue'
import GuessMap from '../GuessMap.vue'
import PointsLeft from '../PointsLeft.vue'
import RoundCountdown from '../RoundCountdown.vue'
import { NO_MOVE, roundClock, speedCounts } from '../../lib/movement'
import { watchAway } from '../../lib/away'
import { ui } from '../../lib/ui'

const ch = useChallengeStore()
const streetView = ref(null)
const now = ref(ch.serverNow())
const location = computed(() => ch.locations[ch.roundIndex])
/** The pin on the guess map, if any, not yet sent with Guess. */
const pin = ref(null)
let timer
let stopWatching

const clock = computed(() => {
  const started = ch.myResult?.roundStartedAt
  return started ? roundClock(ch.settings, (now.value - started) / 1000) : null
})

onMounted(() => {
  stopWatching = watchAway(ch.roundId(ch.roundIndex))
  timer = setInterval(() => {
    now.value = ch.serverNow()
    if (clock.value?.over) {
      clearInterval(timer)
      ch.submitGuess(pin.value) // a pin that's down counts, even without pressing Guess
    }
  }, 250)
})
onUnmounted(() => {
  clearInterval(timer)
  stopWatching()
})

function exitGame() {
  const clock = ch.settings.timeLimit ? "This round's clock keeps running while you're away, and if time runs out the round scores 0. " : ''
  if (window.confirm(`Leave for now? ${clock}Your rounds so far are saved; open the challenge again to carry on.`)) ch.close()
}
</script>

<template>
  <div :class="ui.play">
    <RoundCountdown v-if="clock?.countdown" :left="clock.countdown" :settings="ch.settings" />
    <StreetView v-if="location" ref="streetView" :location="location" :movement="ch.settings.movement" />
    <header :class="ui.hud">
      <span>Round {{ ch.roundIndex + 1 }} / {{ ch.settings.rounds }}</span>
      <span>Score {{ (ch.myResult?.total ?? 0).toLocaleString() }}</span>
      <span v-if="clock?.freeLook" class="text-brand">👀 Free look {{ clock.text }}</span>
      <span v-else-if="clock" :class="{ 'text-urgent': clock.urgent }">⏱ {{ clock.text }}</span>
      <PointsLeft
        v-if="speedCounts(ch.settings) && ch.myResult?.roundStartedAt"
        :settings="ch.settings"
        :started-at="ch.myResult.roundStartedAt"
        :clock="ch.serverNow"
      />
    </header>
    <button v-if="ch.settings.movement !== NO_MOVE" :class="ui.returnBtn" title="Return to start" @click="streetView?.returnToStart()">⟲<span class="compact:hidden"> Start point</span></button>
    <button :class="ui.exitBtn" title="Leave game" @click="exitGame">✕<span class="compact:hidden"> Exit</span></button>
    <GuessMap @pin="pin = $event" :region="ch.settings.region" :movement="ch.settings.movement" :spots="ch.locations" @guess="ch.submitGuess">
      <template v-if="clock" #clock>
        <span v-if="clock.freeLook" class="text-brand">👀 Free look {{ clock.text }}</span>
        <span v-else :class="{ 'text-urgent': clock.urgent }">⏱ {{ clock.text }}</span>
        <PointsLeft
          v-if="speedCounts(ch.settings) && ch.myResult?.roundStartedAt"
          inline
          :settings="ch.settings"
          :started-at="ch.myResult.roundStartedAt"
          :clock="ch.serverNow"
        />
      </template>
    </GuessMap>
    <p
      v-if="ch.error"
      class="absolute top-16 left-1/2 z-3 -translate-x-1/2 rounded-[10px] bg-[#fee2e2] px-4 py-2 font-semibold text-urgent"
    >
      {{ ch.error }}
    </p>
  </div>
</template>
