<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { useGameStore } from '../stores/game'
import { addMarker, addGuessLine, fitTo, cardClearance, COLORS, explore } from '../lib/mapHelpers'
import { takeMap } from '../lib/sharedMap'
import RoundBreakdown from './RoundBreakdown.vue'
import ScoringInfo from './ScoringInfo.vue'
import MapTypeSwitch from './MapTypeSwitch.vue'
import { ui } from '../lib/ui'
import { SINGLE } from '../lib/route'
import { soloText } from '../lib/soloDaily'
import ShareButton from './ShareButton.vue'
import SoloStats from './SoloStats.vue'

const game = useGameStore()
const el = ref(null)
const card = ref(null)
/** Whether Street View is open over the map: the card and buttons step aside. */
const exploring = ref(false)
const mapType = ref(null)
let session
const getMap = () => (session?.active ? session.map : null)

onMounted(async () => {
  // Top right, with the Map / Satellite switch to its left.
  session = await takeMap(el.value, explore('RIGHT_TOP'))
  session.watchStreetView((open) => (exploring.value = open))
  const { map, keep } = session
  if (!session.active) return
  mapType.value?.apply()
  const points = []
  for (const [i, r] of game.rounds.entries()) {
    const answer = { lat: r.location.lat, lng: r.location.lng }
    points.push(answer)
    keep(await addMarker(map, answer, { color: COLORS.answer, label: String(i + 1), title: `Round ${i + 1}` }))
    if (r.guess) {
      points.push(r.guess)
      keep(await addMarker(map, r.guess, { color: COLORS.guess, label: String(i + 1) }))
      keep(await addGuessLine(map, r.guess, answer))
    }
  }
  if (session.active) await fitTo(map, points, { bottom: cardClearance(card.value, el.value) })
})
/** "Your daily", to share. */
const dailyText = () => soloText({ day: game.daily, track: game.track, total: game.totalScore, rounds: game.rounds }, window.location.origin + SINGLE)
onBeforeUnmount(() => session?.release())
</script>

<template>
  <div :class="ui.result">
    <div ref="el" :class="ui.resultMap"></div>
    <MapTypeSwitch v-show="!exploring" ref="mapType" :get-map="getMap" :get-card="() => card" />
    <section v-show="!exploring" ref="card" :class="[ui.resultPanel, 'max-h-[calc(100dvh_-_5.5rem_-_env(safe-area-inset-top))] overflow-auto']">
      <ScoringInfo :settings="game.settings" wide />
      <p :class="ui.big">
        {{ game.totalScore.toLocaleString() }}
        <span :class="ui.muted">/ {{ game.maxScore.toLocaleString() }}</span>
      </p>
      <SoloStats v-if="game.daily" :track="game.track" class="mb-2" />
      <p v-else :class="[ui.muted, ui.para]">Best on this device: {{ game.bestScore.toLocaleString() }}</p>
      <RoundBreakdown :rounds="game.rounds" :settings="game.settings" />
      <div :class="ui.row">
        <ShareButton v-if="game.daily" :text="dailyText()" :class="ui.btnPrimary" />
        <button v-else :class="ui.btnPrimary" @click="game.startGame()">Play again</button>
        <button :class="ui.btn" @click="game.reset()">Home</button>
      </div>
    </section>
  </div>
</template>
