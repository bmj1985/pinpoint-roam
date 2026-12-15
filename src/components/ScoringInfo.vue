<script setup>
import { ref } from 'vue'
import { ui } from '../lib/ui'
import ScoringRules from './ScoringRules.vue'

/**
 * The "i" button in a card's top right corner, and the "How scoring works"
 * window it opens. `choose` means no game has started yet; otherwise it
 * explains the game being played. `family` adds a note on challenges.
 */
defineProps({ settings: { type: Object, required: true }, choose: Boolean, family: Boolean })

const dialog = ref(null)
</script>

<template>
  <button type="button" :class="ui.infoBtn" aria-label="How scoring works" title="How scoring works" @click="dialog.showModal()">
    i
  </button>
  <!-- The dialog has no padding of its own, so a click on it is a click outside the content. -->
  <dialog ref="dialog" :class="ui.dialog" aria-label="How scoring works" @click.self="dialog.close()">
    <div class="flex max-h-[90dvh] flex-col">
      <div class="grid gap-4 px-6 pt-6 pb-4">
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-[1.4rem] font-bold">How scoring works</h2>
          <button type="button" :class="ui.closeBtn" aria-label="Close" @click="dialog.close()">✕</button>
        </div>
      </div>
      <ScoringRules class="min-h-0 overflow-y-auto px-6 pb-6" :settings="settings" :choose="choose" :family="family" />
    </div>
  </dialog>
</template>
