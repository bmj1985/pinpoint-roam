<script setup>
import { computed } from 'vue'
import { useChallengeStore, challengeLink } from '../../stores/challenge'
import { ui } from '../../lib/ui'
import CopyLinkButton from '../CopyLinkButton.vue'

const ch = useChallengeStore()
const link = computed(() => challengeLink(ch.code))
</script>

<template>
  <div class="grid gap-2">
    <p class="my-[0.2rem] text-center text-[2.6rem] font-extrabold tracking-[0.2em] text-brand">{{ ch.code }}</p>
    <div :class="ui.joinRow">
      <input :class="[ui.input, 'flex-1 text-[0.85rem]']" :value="link" readonly @focus="$event.target.select()" />
      <CopyLinkButton :class="[ui.btn, 'flex-none']" :link="link" />
    </div>
  </div>
</template>
