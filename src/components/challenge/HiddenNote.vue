<script setup>
import { onUnmounted, ref } from 'vue'
import { ui } from '../../lib/ui'
import { useHiddenStore } from '../../stores/hidden'

/** Says which challenge was just hidden, with Undo, until you leave the screen. */
const hidden = useHiddenStore()
const failed = ref(false)
onUnmounted(hidden.forgetLast)
async function undo() {
  failed.value = false
  await hidden.undo().catch(() => (failed.value = true))
}
</script>

<template>
  <p v-if="hidden.last" role="status" :class="[ui.small, 'wrap-anywhere']">
    {{ hidden.last.name }} is hidden from your lists. It still counts in All-time.
    <button type="button" class="font-semibold underline" @click="undo">Undo</button>
    <template v-if="failed"> Couldn't undo it. Try again.</template>
  </p>
</template>
