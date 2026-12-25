<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { dailyCode, dayIn, previousDay, TRACK_IDS, TRACKS } from '../../lib/daily'
import { database, getDb } from '../../lib/firebase'
import { shortName } from '../../lib/playerNames'
import { topThree } from '../../lib/topThree'
import { useChallengeStore } from '../../stores/challenge'

/**
 * A bar across the top of the start screen with yesterday's winner of each of the day's games, and their score. The
 * arrow at its end goes on to who came second, then third, then back to the winners. A shared place names everyone
 * in it. A game nobody finished is left out, and with none there's no bar. A game's name opens its whole board.
 *
 * Nothing on it moves, and the arrow swaps the names at once: it was a ticker tape at first, and that motion made
 * people sick.
 */
const ch = useChallengeStore()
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

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' }
const TITLES = { 1: "Yesterday's winners", 2: "Yesterday's 2nd place", 3: "Yesterday's 3rd place" }
const NEXT = { 1: 'Show the winners', 2: 'Show 2nd place', 3: 'Show 3rd place' }
const games = computed(() => TRACK_IDS
  .map((id) => ({ ...TRACKS[id], id, code: dailyCode(previousDay(today.value), id), top: topThree(boards.value[id], TRACKS[id].settings.rounds) }))
  .filter((b) => b.top.length))
/** The places somebody took: after a shared first there's no second. */
const places = computed(() => [1, 2, 3].filter((place) => games.value.some((b) => b.top.some((p) => p.place === place))))
const chosen = ref(1)
/** The place on show: the one chosen, or the winners if a new day's boards have nobody in it. */
const place = computed(() => (places.value.includes(chosen.value) ? chosen.value : 1))
const next = computed(() => places.value[(places.value.indexOf(place.value) + 1) % places.value.length])
const shown = computed(() => games.value
  .map((b) => ({ ...b, players: b.top.filter((p) => p.place === place.value) }))
  .filter((b) => b.players.length))
const points = (p) => p.total.toLocaleString('en-US')
</script>

<template>
  <!-- The first thing in the start screen's grid: it undoes the screen's padding to reach the edges. -->
  <aside
    v-if="games.length"
    aria-label="Yesterday's winners"
    class="relative -mx-4 -mt-[max(1rem,env(safe-area-inset-top))] mb-2 flex min-h-10 flex-wrap items-stretch self-start justify-self-stretch bg-ink/85 pt-[env(safe-area-inset-top)] text-[0.9rem] text-white"
  >
    <p class="flex flex-none items-center bg-brand px-3 font-bold whitespace-nowrap compact:w-full compact:justify-center compact:py-1" aria-live="polite">{{ TITLES[place] }}</p>
    <ul class="flex min-w-0 grow flex-wrap items-center justify-around gap-x-6 px-4 compact:justify-center compact:py-1">
      <li v-for="b in shown" :key="b.id" class="flex min-w-0 items-center gap-2">
        <button
          type="button"
          class="min-h-10 flex-none font-bold disabled:opacity-55 compact:min-h-9"
          :disabled="!!ch.busy"
          :aria-label="`Yesterday's results: ${b.name}`"
          @click="ch.open(b.code)"
        ><span aria-hidden="true">{{ b.icon }}</span> <span class="underline">{{ b.name }}</span></button>
        <ul :aria-label="`${TITLES[place]}: ${b.name}`" class="flex min-w-0 gap-3">
          <li v-for="p in b.players" :key="p.id" class="flex min-w-0 items-center gap-1">
            <span aria-hidden="true">{{ MEDALS[place] }}</span>
            <span class="truncate" :title="p.name">{{ shortName(p.name) }}</span>
            <span class="flex-none font-semibold tabular-nums text-accent">{{ points(p) }}</span>
          </li>
        </ul>
      </li>
    </ul>
    <!-- On a phone it sits in the title's row, at the right. -->
    <button
      v-if="places.length > 1"
      type="button"
      class="min-h-10 w-12 flex-none text-[1.3rem] leading-none font-bold compact:absolute compact:top-[env(safe-area-inset-top)] compact:right-0 compact:min-h-8"
      :aria-label="NEXT[next]"
      :title="NEXT[next]"
      @click="chosen = next"
    >›</button>
  </aside>
</template>
