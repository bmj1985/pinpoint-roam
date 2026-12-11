<script setup>
import { onMounted, ref } from 'vue'
import { useGameStore } from '../stores/game'
import { createMap, addMarker, addGuessLine, fitTo, COLORS } from '../lib/mapHelpers'
import { formatDistance } from '../lib/geo'
import { ui } from '../lib/ui'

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
  <div :class="ui.result">
    <div ref="el" :class="ui.resultMap"></div>
    <section :class="ui.resultPanel">
      <p :class="ui.big">
        {{ game.settings.player ? `${game.settings.player}: ` : '' }}{{ game.totalScore.toLocaleString() }}
        <span :class="ui.muted">/ {{ game.maxScore.toLocaleString() }}</span>
      </p>
      <p :class="[ui.muted, ui.para]">Best on this device: {{ game.bestScore.toLocaleString() }}</p>
      <table :class="ui.table">
        <tr v-for="(r, i) in game.rounds" :key="i">
          <td :class="ui.td">Round {{ i + 1 }}</td>
          <td :class="ui.td">{{ r.guess ? formatDistance(r.distanceKm) : 'No guess' }}</td>
          <td :class="ui.tdNum">{{ r.score.toLocaleString() }}</td>
        </tr>
      </table>
      <div :class="ui.row">
        <button :class="ui.btnPrimary" @click="game.startGame()">Play again</button>
        <button :class="ui.btn" @click="game.reset()">Menu</button>
      </div>
    </section>
  </div>
</template>
