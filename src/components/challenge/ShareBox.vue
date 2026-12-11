<script setup>
import { computed, ref } from 'vue'
import { useChallengeStore, challengeLink } from '../../stores/challenge'

const ch = useChallengeStore()
const link = computed(() => challengeLink(ch.code))
const copied = ref(false)

async function copy() {
  try {
    await navigator.clipboard.writeText(link.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    window.prompt('Copy this link:', link.value)
  }
}
</script>

<template>
  <div class="share-box">
    <p class="room-code">{{ ch.code }}</p>
    <div class="join-row">
      <input class="share-link" :value="link" readonly @focus="$event.target.select()" />
      <button class="btn" @click="copy">{{ copied ? 'Copied!' : 'Copy link' }}</button>
    </div>
  </div>
</template>
