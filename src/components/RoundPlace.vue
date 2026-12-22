<script setup>
import { computed } from 'vue'
import { ui } from '../lib/ui'

/** Which country a round was in (state, in the United States), and whether the pin was in it. `place` is from namePlaces, or null. */
const props = defineProps({ place: { type: Object, default: null }, region: { type: String, default: 'world' } })
const kind = computed(() => (props.region === 'usa' ? 'state' : 'country'))
</script>

<template>
  <div v-if="place" data-testid="where" class="mb-[0.6rem] px-8">
    <p class="font-semibold text-brand">{{ place.answer }}</p>
    {{ ' ' }}
    <p v-if="place.right" :class="[ui.small, 'font-semibold']">✓ Right {{ kind }}</p>
    <p v-else-if="place.guess" :class="[ui.muted, ui.small]">Your pin was in {{ place.guess }}</p>
  </div>
</template>
