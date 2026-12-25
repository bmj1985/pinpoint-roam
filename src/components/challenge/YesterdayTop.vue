<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { dailyCode, dayIn, previousDay, TRACK_IDS, TRACKS } from '../../lib/daily'
import { database, getDb } from '../../lib/firebase'
import { shortName } from '../../lib/playerNames'
import { topThree } from '../../lib/topThree'
import { useChallengeStore } from '../../stores/challenge'

/**
 * A ticker tape across the top of the start screen: yesterday's three best in each of the day's games, with their
 * scores. A game nobody finished is left out, and with none there's no tape. A game's name opens its whole board.
 *
 * It moves slowly and evenly, never faster or slower, as motion makes some people sick. It stops under the pointer
 * or the keyboard, its button stops it for good (kept in this browser), and it never starts for someone whose device
 * asks for less motion: stopped, it scrolls by hand instead.
 */
const ch = useChallengeStore()
const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' }
const STOPPED = 'pinpoint-roam:ticker-stopped'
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
const points = (p) => p.total.toLocaleString('en-US')

/** With storage off it just starts out moving each time. */
const saved = () => { try { return localStorage.getItem(STOPPED) === 'yes' } catch { return false } }
const stopped = ref(saved())
function toggle() {
  stopped.value = !stopped.value
  try { localStorage.setItem(STOPPED, stopped.value ? 'yes' : 'no') } catch {}
}
/** The same pace whatever is on it: about a second for every 45 pixels or so of text. */
const seconds = computed(() => 12 + shown.value.reduce((sum, b) => sum + 5 + b.top.length * 5, 0))
</script>

<template>
  <aside
    v-if="shown.length"
    aria-label="Yesterday's top 3"
    class="absolute inset-x-0 top-0 z-1 flex min-h-10 items-stretch bg-ink/85 pt-[env(safe-area-inset-top)] text-[0.9rem] text-white"
  >
    <p class="flex flex-none items-center bg-brand px-3 font-bold whitespace-nowrap compact:px-2">Yesterday<span class="compact:hidden">'s top 3</span></p>
    <!-- Two copies, one after the other, slide left by one copy's width and start again, so it never jumps. Only the first is read out or tabbed to. -->
    <div class="group/tape flex min-w-0 grow overflow-hidden motion-reduce:overflow-x-auto" :class="stopped && 'overflow-x-auto'" data-tape>
      <div
        v-for="copy in 2"
        :key="copy"
        class="flex min-w-full flex-none items-center justify-around gap-8 px-4 whitespace-nowrap motion-safe:animate-[ticker_linear_infinite] group-hover/tape:[animation-play-state:paused] group-focus-within/tape:[animation-play-state:paused]"
        :class="[stopped && '!animate-none', copy === 2 && (stopped ? 'hidden' : 'motion-reduce:hidden')]"
        :style="{ animationDuration: `${seconds}s` }"
        :aria-hidden="copy === 2 || undefined"
        :inert="copy === 2"
      >
        <div v-for="b in shown" :key="b.id" class="flex items-center gap-3">
          <button
            type="button"
            class="min-h-10 font-bold disabled:opacity-55"
            :disabled="!!ch.busy"
            :aria-label="`Yesterday's results: ${b.name}`"
            @click="ch.open(b.code)"
          ><span aria-hidden="true">{{ b.icon }}</span> <span class="underline">{{ b.name }}</span></button>
          <ol :aria-label="`Yesterday's top 3: ${b.name}`" class="flex gap-3">
            <li v-for="p in b.top" :key="p.id" class="flex items-center gap-1">
              <span role="img" :aria-label="`${p.place}.`">{{ MEDALS[p.place] }}</span>
              <span :title="p.name">{{ shortName(p.name) }}</span>
              <span class="font-semibold tabular-nums text-accent">{{ points(p) }}</span>
            </li>
          </ol>
        </div>
      </div>
    </div>
    <button
      type="button"
      class="flex-none px-3 font-bold motion-reduce:hidden"
      :aria-label="stopped ? 'Start the ticker' : 'Stop the ticker'"
      :title="stopped ? 'Start the ticker' : 'Stop the ticker'"
      :aria-pressed="stopped"
      @click="toggle"
    >{{ stopped ? '▶' : '❚❚' }}</button>
  </aside>
</template>
