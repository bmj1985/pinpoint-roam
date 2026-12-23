<script setup>
import { computed, ref } from 'vue'
import { SCORING_CHOICES, speedCounts } from '../lib/movement'
import { ui } from '../lib/ui'
import { deferred } from '../lib/deferred'

/**
 * The "i" button in a card's top right corner, and the "How scoring works"
 * window it opens. With `choose` (before a game) players can compare both
 * Scoring choices; otherwise it explains just the rules of the game being
 * played. `family` adds a note on challenges, and `wide` gives it two columns on computers.
 */
const props = defineProps({ settings: { type: Object, required: true }, choose: Boolean, family: Boolean, wide: Boolean })

const ScoringRules = deferred('ScoringRules')
const dialog = ref(null)
const speed = ref(false)
/** What the sliders are on, shared by both choices. Opening the window puts them back: the game's own time, and the usual distance and guess. */
const tried = ref(null)
const away = ref(null)
const guessed = ref(null)
const opened = ref(false) // the chart isn't fetched before then
const shown = computed(() => (props.choose ? [false, true] : [speed.value]))

function open() {
  speed.value = speedCounts(props.settings)
  opened.value = true
  tried.value = away.value = guessed.value = null
  dialog.value.showModal()
}
</script>

<template>
  <button type="button" :class="ui.infoBtn" aria-label="How scoring works" title="How scoring works" @click="open">
    i
  </button>
  <!-- The dialog has no padding of its own, so a click on it is a click outside the content. -->
  <dialog ref="dialog" :class="[ui.dialog, choose && ui.dialogHome, wide && ui.dialogColumns]" aria-label="How scoring works" @click.self="dialog.close()">
    <div class="flex max-h-[90dvh] flex-col">
      <!-- The choices go under the title, or beside it when wide, which keeps the window shorter than the start card. -->
      <div :class="['grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-4 px-6 pt-6 pb-4', wide && 'lg:grid-cols-[1fr_400px_1fr] lg:pt-5 lg:pb-2']">
        <h2 class="text-[1.4rem] font-bold">How scoring works</h2>
        <button type="button" :class="[ui.closeBtn, wide && 'lg:col-start-3 lg:row-start-1 lg:justify-self-end']" aria-label="Close" @click="dialog.close()">✕</button>
        <div v-if="choose" :class="[ui.tabs, 'col-span-2', wide && 'lg:col-span-1 lg:col-start-2 lg:row-start-1']">
          <button
            v-for="[value, label] in SCORING_CHOICES"
            :key="label"
            type="button"
            :aria-pressed="speed === value"
            :class="[ui.tab, speed === value && ui.tabOn]"
            @click="speed = value"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <!-- Both choices share one grid cell, so the window is always as tall as the longer one and never jumps. -->
      <div class="grid min-h-0 grid-rows-[minmax(0,1fr)]">
        <ScoringRules
          v-for="value in shown"
          :key="value"
          v-model:tried="tried"
          v-model:away="away"
          v-model:guessed="guessed"
          class="col-start-1 row-start-1 min-w-0 overflow-y-auto px-6 pb-6"
          :class="{ invisible: value !== speed, 'lg:pb-5': wide }"
          :settings="settings"
          :speed="value"
          :choose="choose"
          :family="family"
          :wide="wide"
          :opened="opened"
        />
      </div>
    </div>
  </dialog>
</template>
