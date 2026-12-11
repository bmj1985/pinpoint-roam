<script setup>
import { computed, onMounted, ref } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { createMap, addMarker, addGuessLine, fitTo, COLORS } from '../../lib/mapHelpers'
import { formatDistance, MAX_ROUND_SCORE } from '../../lib/geo'
import { ui } from '../../lib/ui'

const ch = useChallengeStore()
const el = ref(null)
const index = ch.myRounds.length - 1
const round = computed(() => ch.myRounds[index])

onMounted(async () => {
  const loc = ch.locations[index]
  const map = await createMap(el.value, { draggableCursor: null })
  const answer = { lat: loc.lat, lng: loc.lng }
  await addMarker(map, answer, { color: COLORS.answer, title: 'Actual location' })
  if (!round.value.timedOut) {
    const guess = { lat: round.value.lat, lng: round.value.lng }
    await addMarker(map, guess, { color: COLORS.guess, title: 'Your guess' })
    await addGuessLine(map, guess, answer)
    await fitTo(map, [guess, answer])
  } else {
    await fitTo(map, [answer])
  }
})
</script>

<template>
  <div :class="ui.result">
    <div ref="el" :class="ui.resultMap"></div>
    <section :class="ui.resultPanel">
      <p :class="ui.big">{{ round.timedOut ? 'Time ran out' : `${formatDistance(round.distanceKm)} away` }}</p>
      <div :class="ui.bar"><div :class="ui.barFill" :style="{ width: (round.score / MAX_ROUND_SCORE) * 100 + '%' }"></div></div>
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
