<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { useGameStore } from '../stores/game'
import { addMarker, addGuessLine, fitTo, cardClearance, COLORS } from '../lib/mapHelpers'
import { takeMap } from '../lib/sharedMap'
import { formatDistance } from '../lib/geo'
import SpeedScore from './SpeedScore.vue'
import { NO_MOVE } from '../lib/movement'
import { ui } from '../lib/ui'

const game = useGameStore()
const el = ref(null)
const card = ref(null)
let session

onMounted(async () => {
  session = await takeMap(el.value, { draggableCursor: null })
  const { map, keep } = session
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
onBeforeUnmount(() => session?.release())
</script>

<template>
  <div :class="ui.result">
    <div ref="el" :class="ui.resultMap"></div>
    <section ref="card" :class="ui.resultPanel">
      <p :class="ui.big">
        {{ game.settings.player ? `${game.settings.player}: ` : '' }}{{ game.totalScore.toLocaleString() }}
        <span :class="ui.muted">/ {{ game.maxScore.toLocaleString() }}</span>
      </p>
      <p :class="[ui.muted, ui.para]">Best on this device: {{ game.bestScore.toLocaleString() }}</p>
      <table :class="ui.table">
        <tr v-for="(r, i) in game.rounds" :key="i">
          <td :class="ui.td">Round {{ i + 1 }}</td>
          <td :class="ui.td">{{ r.guess ? formatDistance(r.distanceKm) : 'No guess' }}</td>
          <td v-if="game.settings.movement === NO_MOVE" :class="[ui.td, ui.muted, ui.small]"><SpeedScore :round="r" short /></td>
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
