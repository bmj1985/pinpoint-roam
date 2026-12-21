<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { database, getDb } from '../../lib/firebase'
import { DAILY_SETTINGS, dailyCode, nextMidnight, previousDay } from '../../lib/daily'
import { describeSettings } from '../../lib/openChallenges'
import { hasFinished } from '../../lib/roundRankings'
import { formatCountdown } from '../../lib/time'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'
import { useTodaysDaily } from '../../lib/todaysDaily'

/** Today's daily challenge at the top of the Challenge tab, and yesterday's board. */
const ch = useChallengeStore()
const { now, today, todays, mine, closed, done, streak } = useTodaysDaily()
const yesterdays = ref(null)

// Only shown to someone signed in, so the database functions are loaded (see firebase.js).
const { onValue, ref: dbRef } = database
let stop
watch(today, (day) => {
  stop?.()
  stop = onValue(dbRef(getDb(), `challenges/${dailyCode(previousDay(day))}`), (snap) => (yesterdays.value = snap.val()), () => {})
}, { immediate: true })
onUnmounted(() => stop())

const finishedCount = (c) => Object.values(c?.results ?? {}).filter((r) => hasFinished(r, DAILY_SETTINGS.rounds)).length
/** What the button does, or '' if there's nothing left to play or see. */
const action = computed(() => {
  if (closed.value) return finishedCount(todays.value) ? 'See scores' : ''
  return done.value ? 'See scores' : mine.value ? 'Carry on' : "Play today's daily"
})
const yesterdayPlayed = computed(() => finishedCount(yesterdays.value) > 0)
/** Your midnight, or the board's own closing time if that's still to come and sooner. */
const closes = computed(() => (closed.value ? nextMidnight(now.value) : Math.min(nextMidnight(now.value), todays.value?.closesAt ?? Infinity)))
</script>

<template>
  <fieldset :class="[ui.box, ui.dailyBox, 'lg:content-center lg:gap-6']">
    <legend :class="[ui.legend, ui.dailyLegend]">Today's daily</legend>
    <div :class="[ui.small, ui.dailyText]">
      <p class="font-semibold lg:text-[1.05rem]">{{ describeSettings(DAILY_SETTINGS) }}</p>
      <p :class="ui.muted">
        Same places for everyone · {{ closed ? 'closed · next one in' : 'closes in' }} {{ formatCountdown(closes - now) }}
        · {{ finishedCount(todays) }} finished
      </p>
      <p v-if="streak" class="font-semibold lg:text-xl">🔥 {{ streak }} {{ streak === 1 ? 'day' : 'days' }} in a row</p>
    </div>
    <div :class="[ui.row, 'flex-wrap']">
      <button v-if="action" :class="[ui.btnPrimary, ui.dailyBtn]" :disabled="!!ch.busy" @click="ch.openDaily()">{{ action }}</button>
      <button v-if="yesterdayPlayed" :class="ui.btn" :disabled="!!ch.busy" @click="ch.open(dailyCode(previousDay(today)))">
        Yesterday's results
      </button>
    </div>
  </fieldset>
</template>
