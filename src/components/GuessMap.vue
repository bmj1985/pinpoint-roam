<script setup>
import { onMounted, ref } from 'vue'
import { createMap, addMarker, COLORS } from '../lib/mapHelpers'
import { ui } from '../lib/ui'

const emit = defineEmits(['guess'])
const el = ref(null)
const expanded = ref(false)
const guess = ref(null)
let marker

onMounted(async () => {
  const map = await createMap(el.value)
  map.addListener('click', async (e) => {
    guess.value = { lat: e.latLng.lat(), lng: e.latLng.lng() }
    if (marker) {
      marker.position = guess.value
    } else {
      marker = await addMarker(map, guess.value, { color: COLORS.guess, title: 'Your guess' })
    }
  })
})
</script>

<template>
  <div
    class="absolute right-4 bottom-4 z-2 flex flex-col gap-2 transition-[width,height] duration-200"
    :class="
      expanded
        ? 'h-[min(800px,calc(100vh-120px))] w-[min(1100px,calc(100vw-32px))] opacity-100'
        : 'h-[220px] w-[280px] opacity-85'
    "
  >
    <div class="flex justify-end">
      <button
        class="rounded-md bg-white px-2 py-0.5 text-[0.8333rem]"
        :title="expanded ? 'Shrink map' : 'Enlarge map'"
        @click="expanded = !expanded"
      >
        {{ expanded ? '↘ Shrink' : '↖ Enlarge' }}
      </button>
    </div>
    <div class="relative flex flex-1">
      <div ref="el" class="flex-1 overflow-hidden rounded-xl border-3 border-paper"></div>
      <button
        v-if="!expanded"
        class="absolute inset-0 cursor-zoom-in rounded-xl"
        title="Click to enlarge the map"
        @click="expanded = true"
      ></button>
    </div>
    <button :class="[ui.btnPrimary, 'w-full']" :disabled="!guess" @click="emit('guess', guess)">
      {{ guess ? 'Guess' : 'Click the map to place a pin' }}
    </button>
  </div>
</template>
