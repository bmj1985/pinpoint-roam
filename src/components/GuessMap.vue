<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { addMarker, COLORS } from '../lib/mapHelpers'
import { takeMap } from '../lib/sharedMap'
import { compact } from '../lib/compact'
import { flashCountry, greyAtClick, greyAtMapClick, greyCountryAt, shadeUnplayableCountries } from '../lib/countryShading'
import { MOVE } from '../lib/movement'
import { onEnter } from '../lib/keys'
import { ui } from '../lib/ui'

const props = defineProps({
  region: { type: String, default: 'world' },
  movement: { type: String, default: MOVE },
  /** The game's places, so a country greyed out since it was made stays clear if one is there. */
  spots: { type: Array, default: () => [] },
})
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
let shading = null
let marker
let session

function sayBlocked(name) {
  blocked.value = name
  clearTimeout(blockedTimer)
  blockedTimer = setTimeout(() => (blocked.value = ''), 2500)
}

onMounted(async () => {
  session = await takeMap(el.value)
  const { map } = session
  // The pin while it's being made. The first one of a visit waits for Google's marker library to
  // download, and a click in that time must wait for the same pin, not make a second one.
  let making = null
  async function place(point) {
    blocked.value = ''
    guess.value = point
    emit('pin', guess.value)
    making ??= addMarker(map, point, { color: COLORS.guess, title: 'Your guess' }).then(
      (made) => (marker = session.keep(made)),
      () => (making = null), // it couldn't be drawn: the next click tries again, and the guess still counts
    )
    await making
    if (marker) marker.position = guess.value // wherever the latest click was
  }
  const block = (name) => {
    flashCountry(map, shading, name)
    sayBlocked(name)
  }
  shadeUnplayableCountries(map, props, () => session.active)
    .then((s) => {
      shading = s && session.keep(s)
      // With Google's own borders, a click on the grey goes to the country
      // layer, not the map: it may still place a pin, close to an in-play country.
      if (!shading?.layer) return
      const listener = shading.layer.addListener('click', async (e) => {
        const grey = await greyAtClick(shading, e).catch(() => null)
        if (!session.active) return
        if (grey) block(grey)
        else place({ lat: e.latLng.lat(), lng: e.latLng.lng() })
      })
      session.keep({ setMap: () => listener.remove() })
    })
    .catch(() => {})
  session.listen('click', async (e) => {
    const point = { lat: e.latLng.lat(), lng: e.latLng.lng() }
    // Grey countries are never answers, so a pin can't go there. Off every
    // outline (sea, or a coast the simple outlines miss) is fine; so is
    // anywhere, if the outlines fail to load. On Google's own borders every
    // country's clicks go to its layer, so a click here is in no Google
    // country (sea, or a disputed area like Western Sahara's coast).
    const check = shading?.layer ? greyAtMapClick(shading, point) : greyCountryAt(point, props)
    const grey = await check.catch(() => null)
    if (!session.active) return
    if (grey) block(grey)
    else place(point)
  })
})
/** Desktop sizes: the corner map, enlarged, or full screen. */
const size = computed(() => (compact.value ? 'phone' : full.value ? 'full' : expanded.value ? 'large' : 'corner'))
/** The zoom the game last picked by itself. Once the player zooms away from it, their view is kept at every size. */
let autoZoom = null
/** The corner map's starting zoom: the whole world. */
let cornerZoom = null

/** Moves the map straight to a view, with none of Google's animated zooming, which can be dizzying. */
const jump = (map, camera) => map.moveCamera(camera)

/** Google draws the world 256 × 2^zoom pixels wide: pick the zoom where it spans the map once, instead of repeating side by side. */
function fitWorld(map) {
  if (!el.value?.clientWidth) return
  autoZoom = Math.max(cornerZoom, Math.log2(el.value.clientWidth / 256))
  jump(map, { zoom: autoZoom })
}

watch(size, async (now) => {
  const map = session?.map
  if (!map) return
  cornerZoom ??= map.getZoom()
  autoZoom ??= cornerZoom
  // Back in the corner with a pin down: show the pin.
  if (now === 'corner' && guess.value) jump(map, { center: guess.value })
  // The player zoomed in or out themselves: leave the zoom where they put it.
  if (map.getZoom() !== autoZoom) return
  if (now === 'large' || now === 'full') {
    // The map jumps straight to its new size, so one zoom, once it's there, is all it takes.
    await nextTick()
    fitWorld(map)
  } else {
    autoZoom = cornerZoom
    jump(map, { zoom: cornerZoom })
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

// With a pin down, Enter guesses, wherever the map shows.
onEnter(() => guess.value && (!compact.value || expanded.value) && emit('guess', guess.value))

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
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
    :data-covers-view="(compact ? expanded : full) || null"
    :class="
      compact || full
        ? 'fixed inset-0 z-20 flex flex-col gap-2 bg-ink p-2'
        : [
            'absolute right-4 bottom-4 z-2 flex flex-col gap-2',
            expanded
              ? 'h-[min(800px,calc(100vh-120px))] w-[min(1100px,calc(100vw-92px))] opacity-100'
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
      <div ref="el" data-keeps-keys class="relative flex-1 overflow-hidden rounded-xl border-3 border-paper"></div>
      <div
        class="pointer-events-none absolute top-2 left-2 z-1 flex items-center gap-1.5 rounded-md bg-white/90 px-2 py-0.5 text-[0.75rem] font-semibold text-ink shadow"
      >
        <span class="inline-block size-3 rounded-sm border border-[#111827]/40 bg-[#111827]/45" aria-hidden="true"></span>
        Not in play
      </div>
      <!-- The map covers the window here, hiding the round's top bar: keep its clock in view. -->
      <div
        v-if="$slots.clock && (compact || full)"
        data-testid="map-clock"
        class="absolute top-2 right-2 z-1 flex items-center gap-2 rounded-md bg-white/90 px-2 py-0.5 text-[0.8333rem] font-bold text-ink shadow"
      >
        <slot name="clock" />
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
      <button :class="[guess ? ui.btnPrimary : ui.pinPrompt, 'w-full']" :disabled="!guess" :title="guess && !compact ? 'Guess (Enter)' : null" @click="emit('guess', guess)">
        {{ guess ? 'Guess' : compact ? 'Tap the map to place a pin' : 'Click the map to place a pin' }}
      </button>
    </div>
  </div>
</template>
