<script setup>
import { useChallengeStore } from '../../stores/challenge'
import ChallengeIntro from './ChallengeIntro.vue'
import ChallengePlay from './ChallengePlay.vue'
import ChallengeRoundResult from './ChallengeRoundResult.vue'
import ChallengeStandings from './ChallengeStandings.vue'

const ch = useChallengeStore()
</script>

<template>
  <ChallengeIntro v-if="ch.view === 'created' || ch.view === 'intro'" />
  <ChallengePlay v-else-if="ch.view === 'playing'" :key="'p' + ch.roundIndex" />
  <ChallengeRoundResult v-else-if="ch.view === 'round-result'" :key="'r' + ch.roundIndex" />
  <ChallengeStandings v-else-if="ch.view === 'standings'" />
</template>
