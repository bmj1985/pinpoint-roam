<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { createMap, addMarker, addGuessLine, fitTo, COLORS } from '../../lib/mapHelpers'
import { formatDistance } from '../../lib/geo'
import { formatCountdown } from '../../lib/time'
import ShareBox from './ShareBox.vue'
import { ui } from '../../lib/ui'
import PlayerBadge from '../account/PlayerBadge.vue'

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
    drawn.push(await addMarker(map, guess, { color: p.color, label: (p.name || '?').slice(0, 1).toUpperCase(), title: p.name }))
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
  <div :class="ui.result">
    <div ref="el" :class="ui.resultMap"></div>
    <section :class="[ui.resultPanel, 'max-h-[calc(100vh-48px)] overflow-auto']">
      <p :class="ui.big">{{ ch.closed ? 'Final standings' : 'Leaderboard' }}</p>
      <p :class="[ui.muted, ui.small, ui.para]">
        <template v-if="ch.closed">This challenge has closed.</template>
        <template v-else>
          Closes in {{ closesIn }}
          <template v-if="ch.stillPlaying.length"> · {{ ch.stillPlaying.length }} still playing</template>
        </template>
      </p>

      <table v-if="ch.standings.length" :class="ui.table">
        <tr v-for="(p, i) in ch.standings" :key="p.id" :class="{ 'font-extrabold': p.id === ch.uid }">
          <td :class="ui.td">{{ p.total === top ? '🏆' : `${i + 1}.` }}</td>
          <td :class="ui.td"><span :class="ui.dot" :style="{ background: p.color }"></span> <PlayerBadge :name="p.name" :photo-u-r-l="p.photoURL" /></td>
          <td :class="[ui.muted, ui.small, 'py-1 pr-[0.8rem] text-right']">
            {{ p.rounds[shownRound]?.timedOut ? 'timed out' : formatDistance(p.rounds[shownRound]?.distanceKm ?? 0) }}
          </td>
          <td :class="ui.tdNum">{{ p.total.toLocaleString() }}</td>
        </tr>
      </table>
      <p v-else :class="[ui.muted, ui.para]">Nobody finished this challenge.</p>

      <div v-if="ch.stillPlaying.length && !ch.closed" class="mb-[0.8rem]">
        <p :class="[ui.muted, ui.small]">Still playing:</p>
        <div class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[0.9rem]">
          <PlayerBadge v-for="p in ch.stillPlaying" :key="p.id" :name="p.name" :photo-u-r-l="p.photoURL" />
        </div>
      </div>

      <div class="mb-[0.8rem] flex flex-wrap justify-center gap-1">
        <button
          v-for="(_, i) in ch.locations"
          :key="i"
          class="rounded-full border px-[0.7rem] py-[0.2rem] text-[0.85rem]"
          :class="shownRound === i ? 'border-brand bg-brand text-white' : 'border-[#d1d5db] bg-white'"
          @click="shownRound = i"
        >
          Round {{ i + 1 }}
        </button>
      </div>

      <details v-if="!ch.closed" :class="ui.small">
        <summary class="cursor-pointer">Share this challenge</summary>
        <ShareBox />
      </details>
      <div :class="ui.row">
        <button :class="ui.btn" @click="ch.close()">Back to menu</button>
      </div>
    </section>
  </div>
</template>
