<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { currentUser, firebaseConfigured } from '../lib/firebase'
import { capBlocks } from '../lib/capState'
import { dayIn, nextMidnight, TRACK_IDS } from '../lib/daily'
import { roundsPlayed } from '../lib/roundRankings'
import { formatCountdown } from '../lib/time'
import { useGameStore } from '../stores/game'
import { useSoloDailyStore } from '../stores/soloDaily'
import AccountBar from './account/AccountBar.vue'
import TrackRow from './TrackRow.vue'
import { ui } from '../lib/ui'

/** "Your daily" at the top of the Single player tab: one game a day on each track, against your own scores. */
const game = useGameStore()
const solo = useSoloDailyStore()
const stop = solo.show()
const now = ref(Date.now())
const clock = setInterval(() => {
  now.value = Date.now()
  if (dayIn(now.value) !== solo.today) solo.today = dayIn(now.value)
}, 1000)
onUnmounted(() => {
  stop()
  clearInterval(clock)
})
const left = computed(() => nextMidnight(now.value) - now.value)
const number = (n) => Math.round(n).toLocaleString()
const tracks = computed(() => TRACK_IDS.map((id) => {
  const { settings, today, same, average, best } = solo.stats.tracks[id]
  const mine = solo.mine(id)
  const toPlay = (settings.rounds - roundsPlayed(mine?.rounds)) * settings.timeLimit * 1000
  return {
    id, settings,
    done: Boolean(today),
    action: today ? 'Result' : mine ? 'Carry on' : 'Play',
    today: today && number(today.total),
    /** Midnight ends a daily, so a long one started late may not fit. */
    tight: !today && toPlay > left.value,
    past: same > 0,
    average: number(average),
    best: number(best),
  }
}))
/** Hare has the games from when players chose the settings. Said only until there's a game with Hare's own to compare. */
const earlier = computed(() => {
  const { games, same } = solo.stats.tracks.hare
  return same ? 0 : games
})
</script>

<template>
  <fieldset v-if="firebaseConfigured" :class="[ui.box, ui.dailyBox, 'lg:flex lg:flex-col']">
    <legend :class="[ui.legend, ui.dailyLegend]">Your daily</legend>
    <AccountBar v-if="!currentUser" why="Sign in for one game a day on each of three tracks, against your own scores. Only you see them." />
    <template v-else>
      <p :class="[ui.small, ui.muted]">Against your own scores, which only you see · {{ formatCountdown(left) }} left</p>
      <p v-if="solo.stats.streak" class="font-semibold">🔥 {{ solo.stats.streak }} {{ solo.stats.streak === 1 ? 'day' : 'days' }} in a row</p>
      <p v-if="earlier" :class="[ui.small, ui.muted]">Your earlier games had other settings. They still count for your streak, and new averages start here.</p>
      <ul class="grid lg:grow lg:content-evenly">
        <TrackRow
          v-for="t in tracks"
          :key="t.id"
          :track="t.id"
          :settings="t.settings"
          :action="t.action"
          :done="t.done"
          :disabled="game.loading || !solo.results || capBlocks()"
          @go="game.startDaily(t.id)"
        >
          <p v-if="t.done" class="font-semibold">Today: {{ t.today }}</p>
          <p v-if="t.past" :class="ui.muted">Average {{ t.average }} · <span class="whitespace-nowrap">Best {{ t.best }}</span></p>
          <p v-if="t.tight" class="text-urgent">It may not fit before midnight, when it ends.</p>
        </TrackRow>
      </ul>
    </template>
  </fieldset>
</template>
