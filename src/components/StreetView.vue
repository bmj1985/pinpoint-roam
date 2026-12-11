<script setup>
import { onMounted, ref } from 'vue'
import { loadGoogleMaps } from '../lib/googleMaps'

const props = defineProps({ panoId: { type: String, required: true } })
const el = ref(null)
let panorama

onMounted(async () => {
  const maps = await loadGoogleMaps()
  const { StreetViewPanorama } = await maps.importLibrary('streetView')
  panorama = new StreetViewPanorama(el.value, {
    pano: props.panoId,
    pov: { heading: Math.random() * 360, pitch: 0 },
    zoom: 0,
    // Hide everything that would give the answer away.
    addressControl: false,
    showRoadLabels: false,
    fullscreenControl: false,
    motionTracking: false,
    motionTrackingControl: false,
    enableCloseButton: false,
    linksControl: true,
    panControl: true,
    zoomControl: true,
  })
})

/** Jumps back to the panorama the round started at. */
function returnToStart() {
  panorama?.setPano(props.panoId)
}

defineExpose({ returnToStart })
</script>

<template>
  <div ref="el" class="streetview"></div>
</template>
