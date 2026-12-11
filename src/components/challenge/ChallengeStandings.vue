<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { createMap, addMarker, addGuessLine, fitTo, COLORS } from '../../lib/mapHelpers'
import { formatDistance } from '../../lib/geo'
import { formatCountdown } from '../../lib/time'
import ShareBox from './ShareBox.vue'

const ch = useChallengeStore()
const el = ref(null)
const shownRound = ref(0)
let map
let drawn = []

const closesIn = computed(() => formatCountdown(ch.closesAt - ch.now))
const top = computed(() => ch.standings[0]?.total ?? 0)

/** Redraws the chosen round: the answer plus every finished player's pin. */
async function draw() {
  if (!map) return
  drawn.forEach((o) => (o.setMap ? o.setMap(null) : (o.map = null)))
  drawn = []
  const loc = ch.locations[shownRound.value]
  if (!loc) return
  const answer = { lat: loc.lat, lng: loc.lng }
  const points = [answer]
  drawn.push(await addMarker(map, answer, { color: COLORS.answer, title: `Round ${shownRound.value + 1}` }))
  for (const p of ch.standings) {
    const g = p.rounds[shownRound.value]
    if (!g || g.timedOut) continue
    const guess = { lat: g.lat, lng: g.lng }
    points.push(guess)
    drawn.push(await addMarker(map, guess, { color: p.color, label: p.name.slice(0, 1).toUpperCase(), title: p.name }))
    drawn.push(await addGuessLine(map, guess, answer))
  }
  await fitTo(map, points)
}

onMounted(async () => {
  map = await createMap(el.value, { draggableCursor: null })
  await draw()
})
// Live: redraw when another player finishes or a different round is picked.
watch(() => [shownRound.value, ch.standings.length], draw)
</script>

<template>
  <div class="result">
    <div ref="el" class="result-map"></div>
    <section class="result-panel summary standings-panel">
      <p class="big">{{ ch.closed ? 'Final standings' : 'Leaderboard' }}</p>
      <p class="muted small">
        <template v-if="ch.closed">This challenge has closed.</template>
        <template v-else>
          Closes in {{ closesIn }}
          <template v-if="ch.stillPlaying.length"> · {{ ch.stillPlaying.length }} still playing</template>
        </template>
      </p>

      <table v-if="ch.standings.length">
        <tr v-for="(p, i) in ch.standings" :key="p.id" :class="{ me: p.id === ch.uid }">
          <td>{{ p.total === top ? '🏆' : `${i + 1}.` }}</td>
          <td><span class="dot" :style="{ background: p.color }"></span> {{ p.name }}</td>
          <td class="muted small">
            {{ p.rounds[shownRound]?.timedOut ? 'timed out' : formatDistance(p.rounds[shownRound]?.distanceKm ?? 0) }}
          </td>
          <td class="num">{{ p.total.toLocaleString() }}</td>
        </tr>
      </table>
      <p v-else class="muted">Nobody finished this challenge.</p>

      <div class="round-tabs">
        <button
          v-for="(_, i) in ch.locations"
          :key="i"
          :class="{ on: shownRound === i }"
          @click="shownRound = i"
        >
          Round {{ i + 1 }}
        </button>
      </div>

      <details v-if="!ch.closed" class="small">
        <summary>Share this challenge</summary>
        <ShareBox />
      </details>
      <div class="row">
        <button class="btn" @click="ch.close()">Back to menu</button>
      </div>
    </section>
  </div>
</template>
