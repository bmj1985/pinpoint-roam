<script setup>
import { onMounted } from 'vue'
import { useGameStore } from './stores/game'
import { useChallengeStore } from './stores/challenge'
import StartScreen from './components/StartScreen.vue'
import PlayScreen from './components/PlayScreen.vue'
import RoundResult from './components/RoundResult.vue'
import GameSummary from './components/GameSummary.vue'
import ChallengeGame from './components/challenge/ChallengeGame.vue'
import { ui } from './lib/ui'

const game = useGameStore()
const challenge = useChallengeStore()

// A shared link (?c=CODE) opens that challenge straight away.
onMounted(() => {
  const code = new URLSearchParams(window.location.search).get('c')
  if (code && challenge.firebaseConfigured) challenge.open(code)
})
</script>

<template>
  <ChallengeGame v-if="challenge.active" />
  <template v-else>
    <StartScreen v-if="game.phase === 'menu'" />
    <PlayScreen v-else-if="game.phase === 'playing'" :key="game.currentIndex" />
    <RoundResult v-else-if="game.phase === 'result'" :key="'r' + game.currentIndex" />
    <GameSummary v-else-if="game.phase === 'summary'" />
    <div v-if="game.loading" :class="ui.overlay">Finding a place to drop you…</div>
    <div v-if="game.error && game.phase !== 'menu'" :class="ui.overlayError">
      <p>{{ game.error }}</p>
      <button :class="ui.btn" @click="game.reset()">Back to menu</button>
    </div>
  </template>
  <div v-if="challenge.busy" :class="ui.overlay">{{ challenge.busy }}</div>
</template>
