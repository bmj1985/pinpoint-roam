<script setup>
import { onUnmounted, watch } from 'vue'
import { usePlayerStore } from '../../stores/player'

/** A plain note at the top of the screen for badges just earned. It doesn't move: it shows, then goes. */
const player = usePlayerStore()
let timer
watch(() => player.justEarned.length, (n) => {
  clearTimeout(timer)
  if (n) timer = setTimeout(player.dismiss, 8000)
})
onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <div
    v-if="player.justEarned.length"
    role="status"
    class="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-50 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-start gap-3 rounded-xl border-2 border-ink bg-white px-4 py-2 text-left shadow-lg"
  >
    <div>
      <p v-for="b in player.justEarned" :key="b.id" class="font-semibold">
        {{ b.icon }} New badge: {{ b.name }}
      </p>
    </div>
    <button type="button" class="text-[1.1rem] leading-none" aria-label="Close" @click="player.dismiss()">✕</button>
  </div>
</template>
