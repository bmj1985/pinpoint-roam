<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { currentUser, firebaseConfigured } from '../lib/firebase'
import { capBlocks } from '../lib/capState'
import { DAILY_SETTINGS, dayIn, nextMidnight } from '../lib/daily'
import { describeSettings } from '../lib/openChallenges'
import { formatCountdown } from '../lib/time'
import { useGameStore } from '../stores/game'
import { useSoloDailyStore } from '../stores/soloDaily'
import AccountBar from './account/AccountBar.vue'
import SoloStats from './SoloStats.vue'
import { ui } from '../lib/ui'

/** "Your daily" at the top of the Single player tab: one game a day against your own scores. */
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
const done = computed(() => solo.stats.today)
const action = computed(() => (done.value ? 'See your result' : solo.mine ? 'Carry on' : 'Play your daily'))
</script>

<template>
  <fieldset v-if="firebaseConfigured" :class="[ui.box, ui.dailyBox, 'lg:content-evenly lg:gap-3']">
    <legend :class="[ui.legend, ui.dailyLegend]">Your daily</legend>
    <AccountBar v-if="!currentUser" why="Sign in for one game a day against your own scores. Only you see them." />
    <template v-else>
      <div :class="[ui.small, ui.dailyText]">
        <template v-if="done">
          <p class="text-[1rem] font-bold lg:text-2xl">Today: {{ done.total.toLocaleString() }}</p>
          <p :class="ui.muted">Next one in {{ formatCountdown(nextMidnight(now) - now) }}</p>
        </template>
        <template v-else>
          <p class="font-semibold lg:text-[1.05rem]">{{ describeSettings(DAILY_SETTINGS) }}</p>
          <p v-if="solo.stats.games">Your average is {{ Math.round(solo.stats.average).toLocaleString() }}. Can you beat it?</p>
          <p :class="ui.muted">One game a day against your own scores. Only you see them. · {{ formatCountdown(nextMidnight(now) - now) }} left</p>
        </template>
      </div>
      <button :class="[done ? ui.btn : ui.btnPrimary, ui.dailyBtn]" :disabled="game.loading || !solo.results || capBlocks()" @click="game.startDaily()">{{ action }}</button>
      <SoloStats />
    </template>
  </fieldset>
</template>
