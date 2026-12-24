<script setup>
import { computed, watch } from 'vue'
import { trackOfGame } from './lib/daily'
import { useGameStore } from './stores/game'
import { useChallengeStore } from './stores/challenge'
import StartScreen from './components/StartScreen.vue'
import BadgeToast from './components/account/BadgeToast.vue'
import UpdateNote from './components/UpdateNote.vue'
import { CHALLENGES, leave, onBackOrForward, playPath, push, replace, route, SINGLE } from './lib/route'
import { isPointing } from './lib/dailyPointer'
import { pageName } from './lib/pageNames'
import { watchPages } from './lib/pageViews'
import { deferred } from './lib/deferred'
import { deleteOldGames } from './lib/savedGames'
import { ui } from './lib/ui'
import { signingIn } from './lib/firebase'
import { scriptIn, watchForNewVersion } from './lib/newVersion'

// Everything past the start screen comes in a second download, once that's up (see main.js).
const PlayScreen = deferred('PlayScreen')
const RoundResult = deferred('RoundResult')
const GameSummary = deferred('GameSummary')
const ChallengeGame = deferred('ChallengeGame')
const PastPage = deferred('PastPage')
const BadgesPage = deferred('BadgesPage')
const SettingsDialog = deferred('SettingsDialog')

const game = useGameStore()
const challenge = useChallengeStore()

/** Shows what the address asks for: on loading the page, and with the browser's Back and Forward buttons. */
function follow({ page, code }) {
  // The Challenge tab has one address: "/challenge" and unknown addresses are tidied to "/".
  if (page === 'challenges' && window.location.pathname !== CHALLENGES) replace(CHALLENGES)
  if (page === 'challenge' && challenge.firebaseConfigured) challenge.open(code)
  else challenge.unload()
  if (page === 'play') {
    if (game.phase !== 'menu') return
    const track = trackOfGame(code)
    if (track) game.startDaily(track, { resume: true }).then((shown) => shown || route.value.page !== 'play' || replace(SINGLE))
    else if (!game.resumeGame(code)) replace(SINGLE)
  } else if (game.phase !== 'menu') {
    if (game.phase === 'summary' || window.confirm(game.exitQuestion)) game.reset()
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

/** From the "couldn't find a place" screen: leaving a game that's under way ends it, so ask first. */
function backToMenu() {
  if (game.phase === 'summary' || window.confirm(game.exitQuestion)) game.reset()
}

// Between games: on the home screen, or a challenge you haven't started, with nothing on its way.
const betweenGames = computed(() => {
  if (signingIn.value || challenge.busy || game.loading) return false
  if (route.value.page === 'challenge') return challenge.view === 'intro'
  return ['challenges', 'single'].includes(route.value.page) && game.phase === 'menu'
})
watchForNewVersion({ running: scriptIn(document.head.innerHTML), free: betweenGames })

deleteOldGames()
follow(route.value)
onBackOrForward(follow)
watchPages(() => ({
  path: pageName(route.value, game, challenge),
  // Someone else's challenge, from its link or code or the list for everyone.
  invited: route.value.page === 'challenge' && !challenge.isDaily && challenge.challenge?.createdBy !== challenge.uid,
  card: route.value.page === 'challenges' && isPointing(),
}))
</script>

<template>
  <!-- A challenge stays loaded while its Badges link shows the Badges page. -->
  <ChallengeGame v-if="challenge.active && route.page === 'challenge'" />
  <BadgesPage v-else-if="route.page === 'badges'" />
  <PastPage v-else-if="route.page === 'past'" />
  <template v-else>
    <StartScreen v-if="game.phase === 'menu'" />
    <PlayScreen v-else-if="game.phase === 'playing'" :key="game.currentIndex" />
    <RoundResult v-else-if="game.phase === 'result'" :key="'r' + game.currentIndex" />
    <GameSummary v-else-if="game.phase === 'summary'" />
    <SettingsDialog v-if="route.page === 'settings' && game.phase === 'menu'" />
    <div v-if="game.loading" role="status" :class="ui.overlay">Finding a place to drop you…</div>
    <div v-if="game.error && game.phase !== 'menu'" role="alert" :class="ui.overlayError">
      <p>{{ game.error }}</p>
      <div :class="ui.row">
        <button :class="ui.btn" @click="game.tryAgain()">Try again</button>
        <button :class="ui.btn" @click="backToMenu">Home</button>
      </div>
    </div>
  </template>
  <div v-if="challenge.busy" role="status" :class="ui.overlay">{{ challenge.busy }}</div>
  <BadgeToast />
  <UpdateNote />
</template>
