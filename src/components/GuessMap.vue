<script setup>
import { onMounted, ref } from 'vue'
import { createMap, addMarker, COLORS } from '../lib/mapHelpers'

const emit = defineEmits(['guess'])
const el = ref(null)
const expanded = ref(false)
const pinned = ref(false)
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
    class="guess-panel"
    :class="{ expanded: expanded || pinned }"
    @mouseenter="expanded = true"
    @mouseleave="expanded = false"
  >
    <div class="guess-toolbar">
      <button class="icon-btn" :title="pinned ? 'Shrink map' : 'Keep map large'" @click="pinned = !pinned">
        {{ pinned ? '↘' : '↖' }}
      </button>
    </div>
    <div ref="el" class="guess-map"></div>
    <button class="btn primary guess-btn" :disabled="!guess" @click="emit('guess', guess)">
      {{ guess ? 'Guess' : 'Click the map to place a pin' }}
    </button>
  </div>
</template>
