<script setup>
import { onUnmounted } from 'vue'
import { updatedAtStart } from '../lib/newVersion'

/** Says why the page reloaded instead of starting a game. It doesn't move: it shows, then goes. */
const dismiss = () => (updatedAtStart.value = false)
const timer = updatedAtStart.value ? setTimeout(dismiss, 10_000) : null
onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <div
    v-if="updatedAtStart"
    role="status"
    class="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-50 flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-start gap-3 rounded-xl border-2 border-ink bg-white px-4 py-2 text-left shadow-lg"
  >
    <p class="font-semibold">The game just updated to a new version. Please press that button again.</p>
    <button type="button" class="text-[1.1rem] leading-none" aria-label="Close" @click="dismiss()">✕</button>
  </div>
</template>
