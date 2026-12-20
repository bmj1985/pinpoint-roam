<script setup>
/**
 * Map / Satellite switch for the end-of-game maps. Satellite is Google's
 * "hybrid": photos with place names and borders on top. The parent passes
 * a way to get the map; it changes in one step, with no zoom or pan. It sits
 * left of Google's Street View figure in the top right corner.
 */
import { ref } from 'vue'

const props = defineProps({
  /** Gives the Google map, or nothing while it's still loading. */
  getMap: { type: Function, required: true },
  /** The type it opens on. */
  initial: { type: String, default: 'roadmap' },
})

const TYPES = [
  ['roadmap', 'Map'],
  ['hybrid', 'Satellite'],
]
const shown = ref(props.initial)

function pick(type) {
  shown.value = type
  props.getMap()?.setMapTypeId(type)
}

/** For a screen that gets its map after the switch is drawn. */
defineExpose({ apply: () => props.getMap()?.setMapTypeId(shown.value) })
</script>

<template>
  <div
    role="group"
    aria-label="Map type"
    class="absolute top-3 right-[60px] z-2 flex gap-1 rounded-full bg-white/95 p-1 shadow-[0_2px_8px_rgb(0_0_0/0.3)] compact:top-[max(0.75rem,env(safe-area-inset-top))] compact:right-[calc(env(safe-area-inset-right)+60px)]"
  >
    <button
      v-for="[type, label] in TYPES"
      :key="type"
      type="button"
      :aria-pressed="shown === type"
      :class="[
        'rounded-full px-[0.8rem] py-[0.3rem] text-[0.9rem] font-semibold',
        shown === type ? 'bg-brand text-white' : 'text-ink',
      ]"
      @click="pick(type)"
    >
      {{ label }}
    </button>
  </div>
</template>
