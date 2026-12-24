<script setup>
import { nextTick, onMounted, onBeforeUnmount, ref } from 'vue'
import { useGameStore } from '../stores/game'
import { addMarker, addGuessLine, fitTo, cardClearance, COLORS, explore } from '../lib/mapHelpers'
import { takeMap } from '../lib/sharedMap'
import { formatDistance, hasSum, maxRoundScore } from '../lib/geo'
import ScoringInfo from './ScoringInfo.vue'
import SpeedScore from './SpeedScore.vue'
import { famousPlace, placeLabel } from '../lib/famousPlaces'
import { namePlaces } from '../lib/places'
import { onEnter } from '../lib/keys'
import RoundPlace from './RoundPlace.vue'
import { ui } from '../lib/ui'

const game = useGameStore()
const round = game.currentRound
/** The landmark, in a Famous places game. */
const landmark = famousPlace(round.location.place)
const el = ref(null)
const card = ref(null)
/** Whether Street View is open over the map: the card and buttons step aside. */
const exploring = ref(false)
/** The country it was in, and the pin's. A landmark's name already has it. */
const place = ref(null)
let session

onMounted(async () => {
  // Top left: the Exit button has the top right.
  session = await takeMap(el.value, explore('LEFT_TOP'))
  session.watchStreetView((open) => (exploring.value = open))
  const { map, keep } = session
  const answer = { lat: round.location.lat, lng: round.location.lng }
  keep(await addMarker(map, answer, { color: COLORS.answer, title: 'Actual location' }))
  const points = [answer]
  if (round.guess) {
    keep(await addMarker(map, round.guess, { color: COLORS.guess, title: 'Your guess' }))
    keep(await addGuessLine(map, round.guess, answer))
    points.push(round.guess)
  }
  if (!landmark) {
    // Before the map is fitted, as it makes the card taller.
    place.value = await namePlaces(game.settings.region, round.guess, answer).catch(() => null)
    await nextTick()
  }
  if (session.active) await fitTo(map, points, { bottom: cardClearance(card.value, el.value) })
})
onBeforeUnmount(() => session?.release())
onEnter(() => !exploring.value && !game.loading && game.nextRound())

function exitGame() {
  if (window.confirm(game.exitQuestion)) game.reset()
}
</script>

<template>
  <div :class="ui.result">
    <div ref="el" :class="ui.resultMap"></div>
    <button v-show="!exploring" :class="ui.exitBtn" title="Exit game" @click="exitGame">✕<span class="compact:hidden"> Exit</span></button>
    <section v-show="!exploring" ref="card" :class="ui.resultPanel">
      <ScoringInfo :settings="game.settings" wide />
      <p v-if="landmark" :class="ui.landmark">📍 {{ placeLabel(landmark) }}</p>
      <template v-if="round.guess">
        <p :class="ui.big">{{ formatDistance(round.distanceKm) }} away</p>
      </template>
      <p v-else :class="ui.big">Time ran out</p>
      <RoundPlace :place="place" :region="game.settings.region" />
      <div :class="ui.bar"><div :class="ui.barFill" :style="{ width: (round.score / maxRoundScore(game.settings)) * 100 + '%' }"></div></div>
      <p v-if="hasSum(round)" :class="[ui.muted, ui.para]"><SpeedScore :round="round" :region="game.settings.region" /></p>
      <p :class="ui.para">{{ round.score.toLocaleString() }} points · total {{ game.totalScore.toLocaleString() }}</p>
      <button :class="ui.btnPrimary" :disabled="game.loading" @click="game.nextRound()">
        {{ game.isLastRound ? 'See summary' : 'Next round' }}
      </button>
    </section>
  </div>
</template>
