<script setup>
import { ref } from 'vue'

/**
 * Sends a result to a group chat: the phone's share sheet where there is one,
 * otherwise a copy to paste. Not shown without a text.
 */
const props = defineProps({ text: { type: String, required: true } })
const copied = ref(false)

async function share() {
  if (navigator.share) {
    try {
      await navigator.share({ text: props.text })
    } catch {} // closed without sharing
    return
  }
  try {
    await navigator.clipboard.writeText(props.text)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    window.prompt('Copy your result:', props.text)
  }
}
</script>

<template>
  <button v-if="text" type="button" @click="share">{{ copied ? 'Copied!' : 'Share my result' }}</button>
</template>
