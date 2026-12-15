<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { addMarker, addGuessLine, fitTo, cardClearance, COLORS } from '../../lib/mapHelpers'
import { takeMap } from '../../lib/sharedMap'
import { formatDistance, maxRoundScore } from '../../lib/geo'
import ScoringInfo from '../ScoringInfo.vue'
import SpeedScore from '../SpeedScore.vue'
import { ui } from '../../lib/ui'

const ch = useChallengeStore()
const el = ref(null)
const card = ref(null)
let session
const index = ch.myRounds.length - 1
const round = computed(() => ch.myRounds[index])

onMounted(async () => {
  const loc = ch.locations[index]
  session = await takeMap(el.value, { draggableCursor: null })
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
  if (session.active) await fitTo(map, points, { bottom: cardClearance(card.value, el.value) })
})
onBeforeUnmount(() => session?.release())
</script>

<template>
  <div :class="ui.result">
    <div ref="el" :class="ui.resultMap"></div>
    <section ref="card" :class="ui.resultPanel">
      <ScoringInfo :settings="ch.settings" family />
      <p :class="ui.big">{{ round.timedOut ? 'Time ran out' : `${formatDistance(round.distanceKm)} away` }}</p>
      <div :class="ui.bar"><div :class="ui.barFill" :style="{ width: (round.score / maxRoundScore(ch.settings)) * 100 + '%' }"></div></div>
      <p v-if="round.multiplier != null" :class="[ui.muted, ui.para]"><SpeedScore :round="round" :region="ch.settings.region" /></p>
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
