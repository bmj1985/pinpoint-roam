<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { dailyCode, dayIn, previousDay, TRACK_IDS, TRACKS } from '../../lib/daily'
import { database, getDb } from '../../lib/firebase'
import { topThree } from '../../lib/topThree'
import { ui } from '../../lib/ui'
import { useChallengeStore } from '../../stores/challenge'
import PlayerBadge from '../account/PlayerBadge.vue'

/**
 * Yesterday's three best in each of the day's games, on the Challenge tab. A game nobody finished is left out, and
 * with none there's no section. A game's name opens its whole board.
 *
 * Phones list each game's three with photos and scores. Computers have a low strip across the card instead, a game to
 * a column and its three names on one line, so the start card still fits a laptop's window; the score shows on hover.
 */
const ch = useChallengeStore()
const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' }
const points = (p) => p.total.toLocaleString('en-US')
const today = ref(dayIn())
const boards = ref({}) // yesterday's, by track; null for one nobody opened

// Only shown to someone signed in, so the database functions are loaded (see firebase.js).
const { onValue, ref: dbRef } = database
let stops = []
function watchBoards() {
  stops.forEach((stop) => stop())
  boards.value = {}
  const day = previousDay(today.value)
  stops = TRACK_IDS.map((track) =>
    onValue(dbRef(getDb(), `challenges/${dailyCode(day, track)}`), (snap) => (boards.value = { ...boards.value, [track]: snap.val() }), () => {}))
}
watchBoards()
const clock = setInterval(() => {
  if (dayIn() === today.value) return
  today.value = dayIn()
  watchBoards()
}, 1000)
onUnmounted(() => {
  stops.forEach((stop) => stop())
  clearInterval(clock)
})

const shown = computed(() => TRACK_IDS
  .map((id) => ({ ...TRACKS[id], id, code: dailyCode(previousDay(today.value), id), top: topThree(boards.value[id], TRACKS[id].settings.rounds) }))
  .filter((b) => b.top.length))
</script>

<template>
  <fieldset v-if="shown.length" :class="[ui.box, 'gap-2 pb-2 lg:gap-0 lg:pt-1 low:pt-0 low:pb-1']">
    <legend :class="ui.legend">Yesterday's top 3</legend>
    <ul class="grid gap-x-6 gap-y-2 lg:auto-cols-fr lg:grid-flow-col">
      <li v-for="b in shown" :key="b.id" class="grid min-w-0 content-start gap-0.5">
        <button
          type="button"
          :class="[ui.tapLink, 'justify-self-start text-left font-bold disabled:opacity-55 lg:text-[0.95rem]']"
          :disabled="!!ch.busy"
          :aria-label="`Yesterday's results: ${b.name}`"
          @click="ch.open(b.code)"
        ><span aria-hidden="true">{{ b.icon }}</span> <span class="underline">{{ b.name }}</span></button>
        <ol :aria-label="`Yesterday's top 3: ${b.name}`" class="grid min-w-0 gap-0.5 lg:flex lg:gap-x-3">
          <li v-for="p in b.top" :key="p.id" :class="[ui.small, 'flex min-w-0 items-center gap-1.5 lg:gap-1']" :title="`${points(p)} points`">
            <span class="flex-none" role="img" :aria-label="`${p.place}.`">{{ MEDALS[p.place] }}</span>
            <PlayerBadge :name="p.name" :photo-u-r-l="p.photoURL" size="size-5 lg:hidden" class="grow lg:grow-0" />
            <span class="flex-none font-semibold tabular-nums lg:hidden">{{ points(p) }}</span>
          </li>
        </ol>
      </li>
    </ul>
  </fieldset>
</template>
