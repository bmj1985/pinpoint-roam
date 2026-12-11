<script setup>
import { computed, ref } from 'vue'
import { useChallengeStore, challengeLink } from '../../stores/challenge'
import { ui } from '../../lib/ui'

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
  <div class="grid gap-2">
    <p class="my-[0.2rem] text-center text-[2.6rem] font-extrabold tracking-[0.2em] text-brand">{{ ch.code }}</p>
    <div :class="ui.joinRow">
      <input :class="[ui.input, 'flex-1 text-[0.85rem]']" :value="link" readonly @focus="$event.target.select()" />
      <button :class="[ui.btn, 'flex-none']" @click="copy">{{ copied ? 'Copied!' : 'Copy link' }}</button>
    </div>
  </div>
</template>
