<script setup>
import { computed } from 'vue'
import { FAIR_PLAY, gameBasics } from '../lib/howToPlay'
import { ui } from '../lib/ui'

/** "How to play" on a game's start page: what its settings mean, in short lines, then the fair play rules. */
const props = defineProps({
  settings: { type: Object, required: true },
  /** Which of the day's games it is, or '' for any other. */
  track: { type: String, default: '' },
  /** Others play the same places. */
  together: Boolean,
})
const lines = computed(() => gameBasics(props.settings, { track: props.track || undefined, together: props.together }))
</script>

<template>
  <section aria-label="How to play" :class="[ui.box, ui.small, 'gap-1.5 text-left']">
    <h2 class="font-bold">How to play</h2>
    <ul class="grid list-disc gap-0.5 pl-5">
      <li v-for="line in lines" :key="line">{{ line }}</li>
    </ul>
    <h2 class="font-bold">Fair play</h2>
    <ul class="grid list-disc gap-0.5 pl-5">
      <li v-for="(line, i) in FAIR_PLAY" :key="line" :class="i === 0 && 'font-semibold'">{{ line }}</li>
    </ul>
  </section>
</template>
