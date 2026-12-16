<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { addMarker, addGuessLine, fitTo, cardClearance, COLORS } from '../../lib/mapHelpers'
import { takeMap } from '../../lib/sharedMap'
import { formatDistance, hasSum } from '../../lib/geo'
import { formatCountdown } from '../../lib/time'
import ShareBox from './ShareBox.vue'
import RoundBreakdown from '../RoundBreakdown.vue'
import ScoringInfo from '../ScoringInfo.vue'
import SpeedScore from '../SpeedScore.vue'
import { MOVEMENTS } from '../../lib/movement'
import { ui } from '../../lib/ui'
import PlayerBadge from '../account/PlayerBadge.vue'

const ch = useChallengeStore()
const el = ref(null)
const card = ref(null)
let session
const shownRound = ref(0)
let map
let drawn = []

const closesIn = computed(() => formatCountdown(ch.closesAt - ch.now))
const top = computed(() => ch.standings[0]?.total ?? 0)

/** Redraws the chosen round: the answer plus every finished player's pin. */
async function draw() {
  if (!map || !session.active) return
  drawn.forEach((o) => (o.setMap ? o.setMap(null) : (o.map = null)))
  drawn = []
  const loc = ch.locations[shownRound.value]
  if (!loc) return
  const answer = { lat: loc.lat, lng: loc.lng }
  const points = [answer]
  drawn.push(session.keep(await addMarker(map, answer, { color: COLORS.answer, title: `Round ${shownRound.value + 1}` })))
  for (const p of ch.standings) {
    const g = p.rounds[shownRound.value]
    if (!g || g.timedOut) continue
    const guess = { lat: g.lat, lng: g.lng }
    points.push(guess)
    drawn.push(session.keep(await addMarker(map, guess, { color: p.color, label: (p.name || '?').slice(0, 1).toUpperCase(), title: p.name })))
    drawn.push(session.keep(await addGuessLine(map, guess, answer)))
  }
  if (session.active) await fitTo(map, points, { bottom: cardClearance(card.value, el.value) })
}

onMounted(async () => {
  session = await takeMap(el.value, { draggableCursor: null })
  map = session.map
  await draw()
})
onBeforeUnmount(() => session?.release())
// Live: redraw when another player finishes or a different round is picked.
watch(() => [shownRound.value, ch.standings.length], draw)
</script>

<template>
  <div :class="ui.result">
    <div ref="el" :class="ui.resultMap"></div>
    <section ref="card" :class="[ui.resultPanel, 'max-h-[calc(100vh-48px)] overflow-auto']">
      <ScoringInfo :settings="ch.settings" family />
      <p v-if="ch.name" class="px-6 text-[1.1rem] font-bold wrap-anywhere">{{ ch.name }}</p>
      <p :class="ui.big">{{ ch.closed ? 'Final standings' : 'Leaderboard' }}</p>
      <p :class="[ui.muted, ui.small, ui.para]">
        {{ MOVEMENTS[ch.settings.movement] }} ·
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
            <template v-if="hasSum(p.rounds[shownRound])"><br /><SpeedScore :round="p.rounds[shownRound]" short /></template>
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

      <details v-if="ch.myRounds.length" :class="[ui.small, 'mb-2']">
        <summary class="cursor-pointer">How your score adds up</summary>
        <RoundBreakdown :rounds="ch.myRounds" :settings="ch.settings" />
      </details>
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
