<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { addMarker, COLORS } from '../lib/mapHelpers'
import { takeMap } from '../lib/sharedMap'
import { compact } from '../lib/compact'
import { shadeUnplayableCountries } from '../lib/countryShading'
import { MOVE } from '../lib/movement'
import { ui } from '../lib/ui'

const props = defineProps({ region: { type: String, default: 'world' }, movement: { type: String, default: MOVE } })
/** `pin` fires whenever the pin moves, so the round can still be scored if time runs out. */
const emit = defineEmits(['guess', 'pin'])
const el = ref(null)
/** Desktop: the corner map is enlarged. Phones: the full-screen map sheet is open. */
const expanded = ref(false)
const guess = ref(null)
let marker
let session

onMounted(async () => {
  session = await takeMap(el.value)
  const { map } = session
  // Only a hint: the map works without it.
  shadeUnplayableCountries(map, props, () => session.active).catch(() => {})
  session.listen('click', async (e) => {
    guess.value = { lat: e.latLng.lat(), lng: e.latLng.lng() }
    emit('pin', guess.value)
    if (marker) {
      marker.position = guess.value
    } else {
      marker = session.keep(await addMarker(map, guess.value, { color: COLORS.guess, title: 'Your guess' }))
    }
  })
})
onBeforeUnmount(() => session?.release())

// Turning a phone round can switch layouts; start the new one closed.
watch(compact, () => {
  expanded.value = false
})
</script>

<template>
  <!-- Phones: a round map button; tapping it opens the map full screen. The pin stays put in between. -->
  <button
    v-if="compact && !expanded"
    class="absolute z-2 flex size-16 flex-col items-center justify-center rounded-full border-3 border-paper bg-brand text-[0.75rem] font-bold text-white shadow-[0_6px_18px_rgb(0_0_0/0.35)]"
    style="right: max(1rem, env(safe-area-inset-right)); bottom: max(2.25rem, env(safe-area-inset-bottom))"
    @click="expanded = true"
  >
    <span class="text-[1.4rem] leading-none">🗺</span>
    {{ guess ? 'Pinned' : 'Guess' }}
  </button>

  <div
    v-show="!compact || expanded"
    :class="
      compact
        ? 'fixed inset-0 z-20 flex flex-col gap-2 bg-ink p-2'
        : [
            'absolute right-4 bottom-4 z-2 flex flex-col gap-2 transition-[width,height] duration-200',
            expanded
              ? 'h-[min(800px,calc(100vh-120px))] w-[min(1100px,calc(100vw-32px))] opacity-100'
              : 'h-[220px] w-[280px] opacity-85',
          ]
    "
    :style="
      compact
        ? {
            paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
            paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
          }
        : null
    "
  >
    <div v-if="!compact" class="flex justify-end">
      <button
        class="rounded-md bg-white px-2 py-0.5 text-[0.8333rem]"
        :title="expanded ? 'Shrink map' : 'Enlarge map'"
        @click="expanded = !expanded"
      >
        {{ expanded ? '↘ Shrink' : '↖ Enlarge' }}
      </button>
    </div>
    <div class="relative flex min-h-0 flex-1">
      <div ref="el" class="relative flex-1 overflow-hidden rounded-xl border-3 border-paper"></div>
      <button
        v-if="!compact && !expanded"
        class="absolute inset-0 cursor-zoom-in rounded-xl"
        title="Click to enlarge the map"
        @click="expanded = true"
      ></button>
    </div>
    <div :class="compact ? 'grid grid-cols-[auto_1fr] gap-2' : 'contents'">
      <button v-if="compact" :class="ui.btn" @click="expanded = false">← Street View</button>
      <button :class="[ui.btnPrimary, 'w-full']" :disabled="!guess" @click="emit('guess', guess)">
        {{ guess ? 'Guess' : compact ? 'Tap the map to place a pin' : 'Click the map to place a pin' }}
      </button>
    </div>
  </div>
</template>
