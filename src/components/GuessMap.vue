<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { addMarker, COLORS } from '../lib/mapHelpers'
import { takeMap } from '../lib/sharedMap'
import { compact } from '../lib/compact'
import { flashCountry, greyCountryAt, shadeUnplayableCountries } from '../lib/countryShading'
import { MOVE } from '../lib/movement'
import { ui } from '../lib/ui'

const props = defineProps({ region: { type: String, default: 'world' }, movement: { type: String, default: MOVE } })
/** `pin` fires whenever the pin moves, so the round can still be scored if time runs out. */
const emit = defineEmits(['guess', 'pin'])
const el = ref(null)
/** Desktop: the corner map is enlarged. Phones: the full-screen map sheet is open. */
const expanded = ref(false)
/** Desktop: the map fills the whole window, like the phone sheet. */
const full = ref(false)
const guess = ref(null)
/** The grey country last clicked, named for a moment: pins can't go there. */
const blocked = ref('')
let blockedTimer
let greyShapes = []
let marker
let session

function sayBlocked(name) {
  blocked.value = name
  clearTimeout(blockedTimer)
  blockedTimer = setTimeout(() => (blocked.value = ''), 2500)
}

onMounted(async () => {
  resizeWatch = new ResizeObserver(fitWorld)
  resizeWatch.observe(el.value)
  session = await takeMap(el.value)
  const { map } = session
  shadeUnplayableCountries(map, props, () => session.active)
    .then((shapes) => (greyShapes = shapes))
    .catch(() => {})
  session.listen('click', async (e) => {
    const point = { lat: e.latLng.lat(), lng: e.latLng.lng() }
    // Grey countries are never answers, so a pin can't go there. Off every
    // outline (sea, or a coast the simple outlines miss) is fine; so is
    // anywhere, if the outlines fail to load.
    const grey = await greyCountryAt(point, props).catch(() => null)
    if (!session.active) return
    if (grey) {
      flashCountry(map, greyShapes, grey)
      sayBlocked(grey)
      return
    }
    blocked.value = ''
    guess.value = point
    emit('pin', guess.value)
    if (marker) {
      marker.position = guess.value
    } else {
      marker = session.keep(await addMarker(map, guess.value, { color: COLORS.guess, title: 'Your guess' }))
    }
  })
})
/** Desktop sizes: the corner map, enlarged, or full screen. */
const size = computed(() => (compact.value ? 'phone' : full.value ? 'full' : expanded.value ? 'large' : 'corner'))
/** Where the corner map was looking, put back when the map shrinks to the corner again. */
let cornerView = null
/** Where the player last left the enlarged or full screen map this round, put back when it grows again. */
let bigView = null
/** The zoom last picked to fit the world, to tell whether the player has zoomed since. */
let fittedZoom = null
/** True for a moment after the size changes, while the map grows to its new width. */
let fitting = false
let fittingTimer
let resizeWatch

const viewOf = (map) => ({ zoom: map.getZoom(), center: map.getCenter() })
function show(map, { zoom, center }) {
  map.setZoom(zoom)
  map.setCenter(center)
}

/** Google draws the world 256 × 2^zoom pixels wide: pick the zoom where it spans the map once, instead of repeating side by side. */
function fitWorld() {
  const map = session?.map
  if (!fitting || !map || !el.value?.clientWidth) return
  fittedZoom = Math.max(cornerView?.zoom ?? 1, Math.log2(el.value.clientWidth / 256))
  map.setZoom(fittedZoom)
}

const big = (s) => s === 'large' || s === 'full'

watch(size, (now, before) => {
  const map = session?.map
  if (!map) return
  const zoomed = map.getZoom() !== fittedZoom
  if (big(now)) {
    if (big(before)) {
      // Enlarged to full screen or back: keep a zoom the player chose.
      if (zoomed) return
    } else {
      cornerView = viewOf(map)
      if (bigView) {
        // Growing again this round: go back to where the player left it.
        map.setCenter(bigView.center)
        if (bigView.zoomed) return map.setZoom(bigView.zoom)
      }
    }
    // The enlarged map grows over a short animation; keep fitting until it settles.
    fitting = true
    clearTimeout(fittingTimer)
    fittingTimer = setTimeout(() => (fitting = false), 400)
    fitWorld()
  } else {
    fitting = false
    if (big(before)) bigView = { ...viewOf(map), zoomed }
    if (cornerView) show(map, cornerView)
    cornerView = null
  }
})

function goFull() {
  full.value = true
}
function exitFull() {
  full.value = false
  expanded.value = false
}
function onKey(e) {
  if (e.key === 'Escape' && full.value) exitFull()
}
window.addEventListener('keydown', onKey)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  resizeWatch?.disconnect()
  clearTimeout(fittingTimer)
  clearTimeout(blockedTimer)
  session?.release()
})

// Turning a phone round can switch layouts; start the new one closed.
watch(compact, () => {
  expanded.value = false
  full.value = false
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
      compact || full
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
    <div v-if="!compact" class="flex justify-end gap-2">
      <button v-if="full" class="rounded-md bg-white px-2 py-0.5 text-[0.8333rem]" title="Back to the corner map (Esc)" @click="exitFull">
        Exit full screen
      </button>
      <template v-else>
        <button
          class="rounded-md bg-white px-2 py-0.5 text-[0.8333rem]"
          :title="expanded ? 'Shrink map' : 'Enlarge map'"
          @click="expanded = !expanded"
        >
          {{ expanded ? '↘ Shrink' : '↖ Enlarge' }}
        </button>
        <button class="rounded-md bg-white px-2 py-0.5 text-[0.8333rem]" title="Fill the window with the map" @click="goFull">⛶ Full screen</button>
      </template>
    </div>
    <div class="relative flex min-h-0 flex-1">
      <div ref="el" class="relative flex-1 overflow-hidden rounded-xl border-3 border-paper"></div>
      <div
        class="pointer-events-none absolute top-2 left-2 z-1 flex items-center gap-1.5 rounded-md bg-white/90 px-2 py-0.5 text-[0.75rem] font-semibold text-ink shadow"
      >
        <span class="inline-block size-3 rounded-sm border border-[#111827]/40 bg-[#111827]/45" aria-hidden="true"></span>
        Not in play
      </div>
      <div
        v-if="blocked"
        role="status"
        class="pointer-events-none absolute top-10 left-1/2 z-1 max-w-[90%] -translate-x-1/2 rounded-md bg-ink/90 px-3 py-1 text-center text-[0.8333rem] font-semibold text-white shadow"
      >
        {{ blocked }} isn't in play this game
      </div>
      <button
        v-if="!compact && !expanded && !full"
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
