<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { database, getDb } from '../../lib/firebase'
import { DAILY_SETTINGS, dailyCode, dayIn, nextMidnight, previousDay } from '../../lib/daily'
import { describeSettings } from '../../lib/openChallenges'
import { hasFinished } from '../../lib/roundRankings'
import { formatCountdown } from '../../lib/time'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'
import { usePlayerStore } from '../../stores/player'
import { streakNow } from '../../lib/badges'

/** Today's daily challenge at the top of the Challenge tab, and yesterday's board. */
const ch = useChallengeStore()
const now = ref(Date.now())
const today = ref(dayIn())
const todays = ref(null)
const yesterdays = ref(null)

// Only shown to someone signed in, so the database functions are loaded (see firebase.js).
const { onValue, ref: dbRef } = database
let stops = []
function watchDays() {
  stops.forEach((stop) => stop())
  stops = [
    onValue(dbRef(getDb(), `challenges/${dailyCode(today.value)}`), (snap) => (todays.value = snap.val()), () => {}),
    onValue(dbRef(getDb(), `challenges/${dailyCode(previousDay(today.value))}`), (snap) => (yesterdays.value = snap.val()), () => {}),
  ]
}
watchDays()
const clock = setInterval(() => {
  now.value = Date.now()
  if (dayIn(now.value) !== today.value) {
    today.value = dayIn(now.value)
    watchDays()
  }
}, 1000)
onUnmounted(() => {
  stops.forEach((stop) => stop())
  clearInterval(clock)
})

const finishedCount = (c) => Object.values(c?.results ?? {}).filter((r) => hasFinished(r, DAILY_SETTINGS.rounds)).length
const mine = computed(() => todays.value?.results?.[ch.uid])
/** Closed already: a daily made before days followed each player's own midnight can close sooner. */
const closed = computed(() => todays.value?.closesAt <= now.value)
const done = computed(() => hasFinished(mine.value, DAILY_SETTINGS.rounds))
/** What the button does, or '' if there's nothing left to play or see. */
const action = computed(() => {
  if (closed.value) return finishedCount(todays.value) ? 'See scores' : ''
  return done.value ? 'See scores' : mine.value ? 'Carry on' : "Play today's daily"
})
const player = usePlayerStore()
const streak = computed(() => streakNow(player.saved.streak, today.value))
const yesterdayPlayed = computed(() => finishedCount(yesterdays.value) > 0)
/** Your midnight, or the board's own closing time if that's still to come and sooner. */
const closes = computed(() => (closed.value ? nextMidnight(now.value) : Math.min(nextMidnight(now.value), todays.value?.closesAt ?? Infinity)))
</script>

<template>
  <fieldset :class="[ui.box, 'border-brand lg:content-center lg:gap-6 lg:border-2 lg:bg-white lg:text-center']">
    <legend :class="[ui.legend, 'lg:text-xl']">Today's daily</legend>
    <div :class="[ui.small, 'text-left lg:grid lg:gap-2 lg:text-center lg:text-base lg:text-balance']">
      <p class="font-semibold lg:text-[1.05rem]">{{ describeSettings(DAILY_SETTINGS) }}</p>
      <p :class="ui.muted">
        Same places for everyone · {{ closed ? 'closed · next one in' : 'closes in' }} {{ formatCountdown(closes - now) }}
        · {{ finishedCount(todays) }} finished
      </p>
      <p v-if="streak" class="font-semibold lg:text-xl">🔥 {{ streak }} {{ streak === 1 ? 'day' : 'days' }} in a row</p>
    </div>
    <div :class="[ui.row, 'flex-wrap']">
      <button v-if="action" :class="[ui.btnPrimary, 'lg:px-8 lg:py-4 lg:text-xl']" :disabled="!!ch.busy" @click="ch.openDaily()">{{ action }}</button>
      <button v-if="yesterdayPlayed" :class="ui.btn" :disabled="!!ch.busy" @click="ch.open(dailyCode(previousDay(today)))">
        Yesterday's results
      </button>
    </div>
  </fieldset>
</template>
