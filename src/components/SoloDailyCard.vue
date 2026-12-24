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
import DailyLayout from './DailyLayout.vue'
import { ui } from '../lib/ui'

/** "Your daily" at the top of the Single player tab: one game a day, and one of each featured game, against your own scores. */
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
const games = computed(() => TRACK_IDS.map((id) => {
  const { settings, today, same, average, best, streak } = solo.stats[id]
  const mine = solo.mine(id)
  const toPlay = (settings.rounds - roundsPlayed(mine?.rounds)) * settings.timeLimit * 1000
  return {
    id, settings, streak,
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
/** The daily itself has the games from when players chose the settings. Said only until there's one with today's settings to compare. */
const earlier = computed(() => {
  const { games, same } = solo.stats.daily
  return same ? 0 : games
})
</script>

<template>
  <fieldset v-if="firebaseConfigured && !currentUser" :class="[ui.box, ui.dailyBox, 'lg:content-center']">
    <legend :class="[ui.legend, ui.dailyLegend]">Your daily</legend>
    <AccountBar why="Sign in for one game a day against your own scores. Only you see them." />
  </fieldset>
  <DailyLayout
    v-else-if="firebaseConfigured"
    title="Your daily"
    label="Your dailies"
    :games="games"
    :disabled="game.loading || !solo.results || capBlocks()"
    @go="game.startDaily"
  >
    <template #daily="{ game: g }">
      <p :class="ui.muted">Against your own scores, which only you see · {{ formatCountdown(left) }} left</p>
      <p v-if="g.done" class="font-semibold">Today: {{ g.today }}</p>
      <p v-if="g.past" :class="ui.muted">Average {{ g.average }} · <span class="whitespace-nowrap">Best {{ g.best }}</span></p>
      <p v-else-if="earlier" :class="ui.muted">Your earlier games had other settings. They still count for your streak, and a new average starts here.</p>
      <p v-if="g.tight" class="text-urgent">It may not fit before midnight, when it ends.</p>
    </template>
    <template #featured="{ game: g }">
      <p v-if="g.done" class="font-semibold">Today: {{ g.today }}</p>
      <p v-if="g.past" :class="ui.muted">Average {{ g.average }} · <span class="whitespace-nowrap">Best {{ g.best }}</span></p>
      <p v-if="g.tight" class="text-urgent">It may not fit before midnight, when it ends.</p>
    </template>
  </DailyLayout>
</template>
