<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { addMarker, addGuessLine, fitTo, cardClearance, COLORS, explore } from '../../lib/mapHelpers'
import { takeMap } from '../../lib/sharedMap'
import { formatDistance, hasSum, maxRoundScore } from '../../lib/geo'
import ScoringInfo from '../ScoringInfo.vue'
import SpeedScore from '../SpeedScore.vue'
import { famousPlace, placeLabel } from '../../lib/famousPlaces'
import { namePlaces } from '../../lib/places'
import { onEnter } from '../../lib/keys'
import RoundPlace from '../RoundPlace.vue'
import { ui } from '../../lib/ui'

const ch = useChallengeStore()
const el = ref(null)
const card = ref(null)
/** Whether Street View is open over the map: the card and buttons step aside. */
const exploring = ref(false)
/** The country it was in, and the pin's. A landmark's name already has it. */
const place = ref(null)
let session
const index = ch.myRounds.length - 1
const round = computed(() => ch.myRounds[index])
/** The landmark, in a Famous places challenge. */
const landmark = famousPlace(ch.locations[index]?.place)

onMounted(async () => {
  const loc = ch.locations[index]
  // Top left: the Exit button has the top right.
  session = await takeMap(el.value, explore('LEFT_TOP'))
  session.watchStreetView((open) => (exploring.value = open))
  const { map, keep } = session
  const answer = { lat: loc.lat, lng: loc.lng }
  keep(await addMarker(map, answer, { color: COLORS.answer, title: 'Actual location' }))
  const points = [answer]
  if (!round.value.timedOut) {
    const guess = { lat: round.value.lat, lng: round.value.lng }
    keep(await addMarker(map, guess, { color: COLORS.guess, title: 'Your guess' }))
    keep(await addGuessLine(map, guess, answer))
    points.push(guess)
  }
  if (!landmark) {
    // Before the map is fitted, as it makes the card taller.
    place.value = await namePlaces(ch.settings.region, round.value.timedOut ? null : round.value, answer).catch(() => null)
    await nextTick()
  }
  if (session.active) await fitTo(map, points, { bottom: cardClearance(card.value, el.value) })
})
onBeforeUnmount(() => session?.release())
onEnter(() => !exploring.value && ch.nextRound())

function exitGame() {
  if (window.confirm('Leave for now? Your rounds so far are saved; open the challenge again to carry on.')) ch.close()
}
</script>

<template>
  <div :class="ui.result">
    <div ref="el" :class="ui.resultMap"></div>
    <button v-show="!exploring" :class="ui.exitBtn" title="Leave game" @click="exitGame">✕<span class="compact:hidden"> Exit</span></button>
    <section v-show="!exploring" ref="card" :class="ui.resultPanel">
      <ScoringInfo :settings="ch.settings" family wide />
      <p v-if="landmark" :class="ui.landmark">📍 {{ placeLabel(landmark) }}</p>
      <p :class="ui.big">{{ round.timedOut ? 'Time ran out' : `${formatDistance(round.distanceKm)} away` }}</p>
      <RoundPlace :place="place" :region="ch.settings.region" />
      <div :class="ui.bar"><div :class="ui.barFill" :style="{ width: (round.score / maxRoundScore(ch.settings)) * 100 + '%' }"></div></div>
      <p v-if="hasSum(round)" :class="[ui.muted, ui.para]"><SpeedScore :round="round" :region="ch.settings.region" /></p>
      <p :class="ui.para">
        Round {{ index + 1 }} / {{ ch.settings.rounds }} · {{ round.score.toLocaleString() }} points ·
        total {{ (ch.myResult?.total ?? 0).toLocaleString() }}
      </p>
      <button :class="ui.btnPrimary" @click="ch.nextRound()">
        {{ ch.allRoundsPlayed ? 'See the leaderboard' : 'Next round' }}
      </button>
      <p v-if="ch.error" :class="ui.errorText">{{ ch.error }}</p>
    </section>
  </div>
</template>
