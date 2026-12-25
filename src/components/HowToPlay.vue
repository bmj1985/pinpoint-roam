<script setup>
import { ref } from 'vue'
import { deferred } from '../lib/deferred'
import { ui } from '../lib/ui'

/**
 * The "How to play" link on the start card and the window it opens (HowToPlayRules.vue, which comes with the later
 * screens and only once it's opened). A game's own start page says the same for its settings (GameBasics.vue).
 */
const HowToPlayRules = deferred('HowToPlayRules')
const dialog = ref(null)
const opened = ref(false)
function open() {
  opened.value = true
  dialog.value.showModal()
}
</script>

<template>
  <button type="button" :class="[ui.tapLink, 'font-semibold whitespace-nowrap text-brand underline']" @click="open">How to play</button>
  <!-- The dialog has no padding of its own, so a click on it is a click outside the content. -->
  <dialog ref="dialog" :class="[ui.dialog, ui.dialogHome, 'lg:w-[760px]']" aria-label="How to play" @click.self="dialog.close()">
    <div class="flex max-h-[90dvh] flex-col text-left text-ink">
      <div class="flex items-center justify-between gap-3 px-6 pt-6 pb-3">
        <h2 class="text-[1.4rem] font-bold">How to play</h2>
        <button type="button" :class="ui.closeBtn" aria-label="Close" @click="dialog.close()">✕</button>
      </div>
      <HowToPlayRules v-if="opened" />
    </div>
  </dialog>
</template>
