<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { loadGoogleMaps } from '../lib/googleMaps'
import { takePanorama } from '../lib/sharedPanorama'
import { MOVE, NO_MOVE } from '../lib/movement'
import { ui } from '../lib/ui'
import { compact } from '../lib/compact'

const props = defineProps({
  /** The round's spot: { panoId, lat, lng }, with heading and pitch for a famous place. */
  location: { type: Object, required: true },
  movement: { type: String, default: MOVE },
})
const el = ref(null)
let session
let panorama

onMounted(async () => {
  const maps = await loadGoogleMaps()
  const { ControlPosition } = await maps.importLibrary('core')
  if (!el.value) return
  const options = {
    // A famous place faces its landmark; anywhere else starts facing a random way.
    pov: { heading: props.location.heading ?? Math.random() * 360, pitch: props.location.pitch ?? 0 },
    zoom: 0,
    // Hide everything that would give the answer away.
    addressControl: false,
    showRoadLabels: false,
    fullscreenControl: false,
    motionTracking: false,
    motionTrackingControl: false,
    enableCloseButton: false,
    // The compass sits on the left so the guess map (bottom right) never covers it.
    panControl: !compact.value,
    panControlOptions: { position: ControlPosition.LEFT_CENTER },
    // Zoom is handled by the larger buttons in the control bar below.
    zoomControl: false,
  }
  session = await takePanorama(el.value, { start: props.location, locked: props.movement === NO_MOVE, options })
  panorama = session.panorama
  if (!el.value) session.release() // the round ended while this was loading
})
onBeforeUnmount(() => session?.release())

const TURN_STEP = 45

/** Rotates the view left (negative) or right (positive) by `degrees`. */
function turn(degrees) {
  if (!panorama) return
  const pov = panorama.getPov()
  panorama.setPov({ ...pov, heading: (pov.heading + degrees + 360) % 360 })
}

/** Changes the zoom level by `delta`, clamped to Street View's 0 to 4 range. */
function zoomBy(delta) {
  if (!panorama) return
  panorama.setZoom(Math.min(4, Math.max(0, (panorama.getZoom() ?? 0) + delta)))
}

/** Levels the camera back to the horizon at the default zoom. */
function resetView() {
  if (!panorama) return
  panorama.setPov({ ...panorama.getPov(), pitch: 0 })
  panorama.setZoom(0)
}

/** Jumps back to the panorama the round started at. */
function returnToStart() {
  panorama?.setPano(props.location.panoId)
}

defineExpose({ returnToStart })
</script>

<template>
  <div ref="el" class="absolute inset-0 z-0"></div>
  <!-- On phones the buttons stack up the left edge, clear of the map button; pinch zooms on touch screens. -->
  <div
    class="absolute bottom-9 left-4 z-2 flex gap-1.5 compact:bottom-[max(2.25rem,env(safe-area-inset-bottom))] compact:left-[max(0.75rem,env(safe-area-inset-left))] compact:flex-col short:flex-row"
    role="toolbar"
    aria-label="Street View controls"
  >
    <button :class="ui.svBtn" title="Turn left" @click="turn(-TURN_STEP)">↺</button>
    <button :class="ui.svBtn" title="Turn right" @click="turn(TURN_STEP)">↻</button>
    <button :class="[ui.svBtn, 'pointer-coarse:hidden']" title="Zoom in" @click="zoomBy(1)">＋</button>
    <button :class="[ui.svBtn, 'pointer-coarse:hidden']" title="Zoom out" @click="zoomBy(-1)">－</button>
    <button :class="ui.svBtn" title="Level the view and reset zoom" @click="resetView">⊙</button>
  </div>
</template>
