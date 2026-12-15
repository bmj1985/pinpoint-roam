<script setup>
import { ref } from 'vue'

/** A button that copies a link and says so for a moment. */
const props = defineProps({ link: { type: String, required: true } })
const copied = ref(false)

async function copy() {
  try {
    await navigator.clipboard.writeText(props.link)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    window.prompt('Copy this link:', props.link)
  }
}
</script>

<template>
  <button type="button" @click="copy">{{ copied ? 'Copied!' : 'Copy link' }}</button>
</template>
