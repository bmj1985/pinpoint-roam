<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { maxRoundScore } from '../lib/geo'
import { speedShare } from '../lib/movement'

/**
 * The most a perfect guess could still earn when speed counts, ticking down
 * live as the clock runs. It depends on time alone, so it gives nothing away
 * about the place or the pin.
 */
const props = defineProps({
  settings: { type: Object, required: true },
  startedAt: { type: Number, required: true },
  /** The clock `startedAt` was read from. */
  clock: { type: Function, default: Date.now },
  /** Sits in a row of its own (on the guess map), not hanging below the phone's top bar. */
  inline: { type: Boolean, default: false },
})
const now = ref(props.clock())
const points = computed(() =>
  Math.round(maxRoundScore(props.settings) * speedShare((now.value - props.startedAt) / 1000, props.settings.timeLimit)),
)

// Four times a second is as live as a number needs to look; every frame was 60 redraws a second for nothing.
const UPDATE_MS = 250
let timer
onMounted(() => (timer = setInterval(() => (now.value = props.clock()), UPDATE_MS)))
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <!-- On phones the top bar is full, so this hangs just below it. -->
  <span
    v-if="inline"
    class="text-brand tabular-nums"
    title="The most a perfect guess could earn right now"
  >Max {{ points.toLocaleString() }}</span>
  <span
    v-else
    class="text-brand tabular-nums compact:absolute compact:top-full compact:left-1/2 compact:mt-1 compact:-translate-x-1/2 compact:rounded-full compact:bg-paper/92 compact:px-3 compact:py-1"
    title="The most a perfect guess could earn right now"
  >Max {{ points.toLocaleString() }}</span>
</template>
