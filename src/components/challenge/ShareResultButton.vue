<script setup>
import { computed, ref } from 'vue'
import { challengeLink, useChallengeStore } from '../../stores/challenge'
import { resultText } from '../../lib/shareResult'

/**
 * Sends your place and round scores to a group chat: the phone's share sheet
 * where there is one, otherwise a copy to paste.
 */
const ch = useChallengeStore()
const text = computed(() =>
  resultText({ standings: ch.standings, uid: ch.uid, name: ch.name, closed: ch.closed, link: challengeLink(ch.code) }),
)
const copied = ref(false)

async function share() {
  if (navigator.share) {
    try {
      await navigator.share({ text: text.value })
    } catch {} // closed without sharing
    return
  }
  try {
    await navigator.clipboard.writeText(text.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    window.prompt('Copy your result:', text.value)
  }
}
</script>

<template>
  <button v-if="text" type="button" @click="share">{{ copied ? 'Copied!' : 'Share my result' }}</button>
</template>
