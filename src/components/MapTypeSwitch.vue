<script setup>
/**
 * Map / Satellite switch for the end-of-game maps. Satellite is Google's
 * "hybrid": photos with place names and borders on top. The parent passes
 * a way to get the map; it changes in one step, with no zoom or pan. It sits
 * left of Google's Street View figure in the top right corner, but on a
 * phone at the bottom centre of the map that shows, just above a card along
 * the bottom.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { switchSpot } from '../lib/roundRankings'
import { compact } from '../lib/compact'

const props = defineProps({
  /** Gives the Google map, or nothing while it's still loading. */
  getMap: { type: Function, required: true },
  /** The type it opens on. */
  initial: { type: String, default: 'roadmap' },
  /** Gives the card drawn over the map, if any, to keep clear of. */
  getCard: { type: Function, default: () => null },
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

const el = ref(null)
const spot = ref(null)
function place() {
  const map = el.value?.offsetParent?.getBoundingClientRect()
  if (map && compact.value) spot.value = switchSpot(props.getCard()?.getBoundingClientRect(), map)
}
watch(compact, () => nextTick(place))
// The card grows, shrinks, shows and hides (round tabs, Street View): follow it.
let watcher
onMounted(async () => {
  await nextTick()
  watcher = new ResizeObserver(place)
  watcher.observe(el.value.offsetParent ?? document.body)
  const card = props.getCard()
  if (card) watcher.observe(card)
  addEventListener('resize', place)
  place()
})
onBeforeUnmount(() => {
  watcher?.disconnect()
  removeEventListener('resize', place)
})

/** For a screen that gets its map after the switch is drawn. */
defineExpose({ apply: () => props.getMap()?.setMapTypeId(shown.value) })
</script>

<template>
  <div
    role="group"
    aria-label="Map type"
    ref="el"
    class="absolute z-2 flex gap-1 rounded-full bg-white/95 p-1 shadow-[0_2px_8px_rgb(0_0_0/0.3)]"
    :class="compact ? ['-translate-x-1/2', { invisible: !spot }] : 'top-3 right-[60px]'"
    :style="compact && spot ? { left: `${spot.x}px`, bottom: `${spot.bottom}px` } : null"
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
