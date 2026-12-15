<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import StreetView from '../StreetView.vue'
import GuessMap from '../GuessMap.vue'
import { ui } from '../../lib/ui'

const ch = useChallengeStore()
const streetView = ref(null)
const now = ref(ch.serverNow())
const location = computed(() => ch.locations[ch.roundIndex])
/** The pin on the guess map, if any, not yet sent with Guess. */
const pin = ref(null)
let timer

const remaining = computed(() => {
  const limit = ch.settings.timeLimit
  const started = ch.myResult?.roundStartedAt
  if (!limit || !started) return null
  return Math.max(0, Math.ceil((started + limit * 1000 - now.value) / 1000))
})
const clock = computed(() => {
  const s = remaining.value
  return s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})

onMounted(() => {
  timer = setInterval(() => {
    now.value = ch.serverNow()
    if (remaining.value === 0) {
      clearInterval(timer)
      ch.submitGuess(pin.value) // a pin that's down counts, even without pressing Guess
    }
  }, 250)
})
onUnmounted(() => clearInterval(timer))

function exitGame() {
  if (window.confirm('Leave for now? Your rounds so far are saved; open the challenge again to carry on.')) ch.close()
}
</script>

<template>
  <div :class="ui.play">
    <StreetView v-if="location" ref="streetView" :pano-id="location.panoId" />
    <header :class="ui.hud">
      <span>Round {{ ch.roundIndex + 1 }} / {{ ch.settings.rounds }}</span>
      <span>Score {{ (ch.myResult?.total ?? 0).toLocaleString() }}</span>
      <span v-if="clock" :class="{ 'text-urgent': remaining <= 10 }">⏱ {{ clock }}</span>
    </header>
    <button :class="ui.returnBtn" title="Return to start" @click="streetView?.returnToStart()">⟲<span class="compact:hidden"> Start point</span></button>
    <button :class="ui.exitBtn" title="Leave game" @click="exitGame">✕<span class="compact:hidden"> Exit</span></button>
    <GuessMap @pin="pin = $event" :region="ch.settings.region" @guess="ch.submitGuess" />
    <p
      v-if="ch.error"
      class="absolute top-16 left-1/2 z-3 -translate-x-1/2 rounded-[10px] bg-[#fee2e2] px-4 py-2 font-semibold text-urgent"
    >
      {{ ch.error }}
    </p>
  </div>
</template>
