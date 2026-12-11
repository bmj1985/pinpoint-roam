<script setup>
import { onMounted, ref } from 'vue'
import { createMap, addMarker, COLORS } from '../lib/mapHelpers'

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
  <div class="guess-panel" :class="{ expanded }">
    <div class="guess-toolbar">
      <button class="icon-btn" :title="expanded ? 'Shrink map' : 'Enlarge map'" @click="expanded = !expanded">
        {{ expanded ? '↘ Shrink' : '↖ Enlarge' }}
      </button>
    </div>
    <div class="guess-map-wrap">
      <div ref="el" class="guess-map"></div>
      <button
        v-if="!expanded"
        class="guess-map-cover"
        title="Click to enlarge the map"
        @click="expanded = true"
      ></button>
    </div>
    <button class="btn primary guess-btn" :disabled="!guess" @click="emit('guess', guess)">
      {{ guess ? 'Guess' : 'Click the map to place a pin' }}
    </button>
  </div>
</template>
