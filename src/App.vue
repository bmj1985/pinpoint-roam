<script setup>
import { watch } from 'vue'
import { useGameStore } from './stores/game'
import { useChallengeStore } from './stores/challenge'
import StartScreen from './components/StartScreen.vue'
import PlayScreen from './components/PlayScreen.vue'
import RoundResult from './components/RoundResult.vue'
import GameSummary from './components/GameSummary.vue'
import ChallengeGame from './components/challenge/ChallengeGame.vue'
import { HOME, leave, onBackOrForward, playPath, push, replace, route } from './lib/route'
import { deleteOldGames } from './lib/savedGames'
import { ui } from './lib/ui'

const game = useGameStore()
const challenge = useChallengeStore()

/** Shows what the address asks for: on loading the page, and with the browser's Back and Forward buttons. */
function follow({ page, code }) {
  if (page === 'challenge' && challenge.firebaseConfigured) challenge.open(code)
  else challenge.unload()
  if (page === 'play') {
    if (game.phase === 'menu' && !game.resumeGame(code)) replace(HOME)
  } else if (game.phase !== 'menu') {
    if (game.phase === 'summary' || window.confirm('Exit this game? Your progress will be lost.')) game.reset()
    else push(gamePath())
  }
}

// The address follows a single player game. Only starting one adds a step, so Back always leaves the game.
const gamePath = () => (game.phase === 'menu' ? '' : playPath(game.code, game.currentIndex + 1))
watch(gamePath, (path) => {
  if (!path) leave('play')
  else if (route.value.page === 'play') replace(path)
  else push(path)
})

deleteOldGames()
follow(route.value)
onBackOrForward(follow)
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
