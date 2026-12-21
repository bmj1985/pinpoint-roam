<script setup>
import { computed } from 'vue'
import { challengeLink, useChallengeStore } from '../../stores/challenge'
import { resultText } from '../../lib/shareResult'
import ShareButton from '../ShareButton.vue'

/** Shares your place and round scores in this challenge. */
const ch = useChallengeStore()
const text = computed(() =>
  resultText({ standings: ch.standings, uid: ch.uid, name: ch.name, closed: ch.closed, link: challengeLink(ch.code) }),
)
</script>

<template>
  <ShareButton :text="text" />
</template>
