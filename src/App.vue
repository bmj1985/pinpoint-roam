<script setup>
import { useGameStore } from './stores/game'
import StartScreen from './components/StartScreen.vue'
import PlayScreen from './components/PlayScreen.vue'
import RoundResult from './components/RoundResult.vue'
import GameSummary from './components/GameSummary.vue'

const game = useGameStore()
</script>

<template>
  <StartScreen v-if="game.phase === 'menu'" />
  <PlayScreen v-else-if="game.phase === 'playing'" :key="game.currentIndex" />
  <RoundResult v-else-if="game.phase === 'result'" :key="'r' + game.currentIndex" />
  <GameSummary v-else-if="game.phase === 'summary'" />
  <div v-if="game.loading" class="overlay">Finding a place to drop you…</div>
  <div v-if="game.error && game.phase !== 'menu'" class="overlay error">
    <p>{{ game.error }}</p>
    <button class="btn" @click="game.reset()">Back to menu</button>
  </div>
</template>
