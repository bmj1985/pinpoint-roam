<script setup>
import { onMounted, ref } from 'vue'
import { useGameStore } from '../stores/game'
import { createMap, addMarker, addGuessLine, fitTo, COLORS } from '../lib/mapHelpers'
import { formatDistance } from '../lib/geo'

const game = useGameStore()
const el = ref(null)

onMounted(async () => {
  const map = await createMap(el.value, { draggableCursor: null })
  const points = []
  for (const [i, r] of game.rounds.entries()) {
    const answer = { lat: r.location.lat, lng: r.location.lng }
    points.push(answer)
    await addMarker(map, answer, { color: COLORS.answer, label: String(i + 1), title: `Round ${i + 1}` })
    if (r.guess) {
      points.push(r.guess)
      await addMarker(map, r.guess, { color: COLORS.guess, label: String(i + 1) })
      await addGuessLine(map, r.guess, answer)
    }
  }
  await fitTo(map, points)
})
</script>

<template>
  <div class="result">
    <div ref="el" class="result-map"></div>
    <section class="result-panel summary">
      <p class="big">
        {{ game.settings.player ? `${game.settings.player}: ` : '' }}{{ game.totalScore.toLocaleString() }}
        <span class="muted">/ {{ game.maxScore.toLocaleString() }}</span>
      </p>
      <p class="muted">Best on this device: {{ game.bestScore.toLocaleString() }}</p>
      <table>
        <tr v-for="(r, i) in game.rounds" :key="i">
          <td>Round {{ i + 1 }}</td>
          <td>{{ r.guess ? formatDistance(r.distanceKm) : 'No guess' }}</td>
          <td class="num">{{ r.score.toLocaleString() }}</td>
        </tr>
      </table>
      <div class="row">
        <button class="btn primary" @click="game.startGame()">Play again</button>
        <button class="btn" @click="game.reset()">Menu</button>
      </div>
    </section>
  </div>
</template>
