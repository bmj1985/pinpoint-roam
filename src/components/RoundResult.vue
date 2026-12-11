<script setup>
import { onMounted, ref } from 'vue'
import { useGameStore } from '../stores/game'
import { createMap, addMarker, addGuessLine, fitTo, COLORS } from '../lib/mapHelpers'
import { formatDistance, MAX_ROUND_SCORE } from '../lib/geo'

const game = useGameStore()
const round = game.currentRound
const el = ref(null)

onMounted(async () => {
  const map = await createMap(el.value, { draggableCursor: null })
  const answer = { lat: round.location.lat, lng: round.location.lng }
  await addMarker(map, answer, { color: COLORS.answer, title: 'Actual location' })
  if (round.guess) {
    await addMarker(map, round.guess, { color: COLORS.guess, title: 'Your guess' })
    await addGuessLine(map, round.guess, answer)
    await fitTo(map, [round.guess, answer])
  } else {
    await fitTo(map, [answer])
  }
})
</script>

<template>
  <div class="result">
    <div ref="el" class="result-map"></div>
    <section class="result-panel">
      <template v-if="round.guess">
        <p class="big">{{ formatDistance(round.distanceKm) }} away</p>
      </template>
      <p v-else class="big">Time ran out</p>
      <div class="bar"><div :style="{ width: (round.score / MAX_ROUND_SCORE) * 100 + '%' }"></div></div>
      <p>{{ round.score.toLocaleString() }} points · total {{ game.totalScore.toLocaleString() }}</p>
      <button class="btn primary" :disabled="game.loading" @click="game.nextRound()">
        {{ game.isLastRound ? 'See summary' : 'Next round' }}
      </button>
    </section>
  </div>
</template>
