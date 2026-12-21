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
const action = computed(() => (mine.value?.finishedAt ? 'See scores' : mine.value ? 'Carry on' : "Play today's daily"))
const player = usePlayerStore()
const streak = computed(() => streakNow(player.saved.streak, today.value))
const yesterdayPlayed = computed(() => finishedCount(yesterdays.value) > 0)
/** Started before midnight and not finished: there's time until the day is over everywhere. */
const unfinished = computed(() => {
  const mine = yesterdays.value?.results?.[ch.uid]
  return Boolean(mine) && !hasFinished(mine, DAILY_SETTINGS.rounds) && yesterdays.value.closesAt > now.value
})
/** Your midnight, or the board's own closing time if that's sooner (as for days before each had their own midnight). */
const closes = computed(() => Math.min(nextMidnight(now.value), todays.value?.closesAt ?? Infinity))
</script>

<template>
  <fieldset :class="[ui.box, 'border-brand']">
    <legend :class="ui.legend">Today's daily</legend>
    <div :class="[ui.small, 'text-left']">
      <p class="font-semibold">{{ describeSettings(DAILY_SETTINGS) }}</p>
      <p :class="ui.muted">
        Same places for everyone · closes in {{ formatCountdown(closes - now) }}
        · {{ finishedCount(todays) }} finished
      </p>
      <p v-if="streak" class="font-semibold">🔥 {{ streak }} {{ streak === 1 ? 'day' : 'days' }} in a row</p>
    </div>
    <div :class="[ui.row, 'flex-wrap']">
      <button :class="ui.btnPrimary" :disabled="!!ch.busy" @click="ch.openDaily()">{{ action }}</button>
      <button v-if="yesterdayPlayed || unfinished" :class="ui.btn" :disabled="!!ch.busy" @click="ch.open(dailyCode(previousDay(today)))">
        {{ unfinished ? "Finish yesterday's" : "Yesterday's results" }}
      </button>
    </div>
  </fieldset>
</template>
