<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { database, getDb } from '../../lib/firebase'
import { dailyCode, dayIn, nextMidnight, previousDay, TRACK_IDS, TRACKS } from '../../lib/daily'
import { takePointer } from '../../lib/dailyPointer'
import { hasFinished } from '../../lib/roundRankings'
import { formatCountdown } from '../../lib/time'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'
import { usePlayerStore } from '../../stores/player'
import { streakNow, streakOf } from '../../lib/badges'
import DailyLayout from '../DailyLayout.vue'

/** The Daily at the top of the Challenge tab and the featured games under it, each with yesterday's board. */
const ch = useChallengeStore()
/** Outlined for someone a finished challenge's card sent here to find them. Never animated: motion makes some people sick. */
const outlined = takePointer()
const now = ref(Date.now())
const today = ref(dayIn())
const boards = ref({}) // today's and yesterday's, by code; null for one nobody has opened

// Only shown to someone signed in, so the database functions are loaded (see firebase.js).
const { onValue, ref: dbRef } = database
let stops = []
function watchDays() {
  stops.forEach((stop) => stop())
  stops = [today.value, previousDay(today.value)].flatMap((day) => TRACK_IDS.map((track) => {
    const code = dailyCode(day, track)
    return onValue(dbRef(getDb(), `challenges/${code}`), (snap) => (boards.value = { ...boards.value, [code]: snap.val() }), () => {})
  }))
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

const player = usePlayerStore()
const games = computed(() => TRACK_IDS.map((id) => {
  const { name, settings: usual } = TRACKS[id]
  const board = boards.value[dailyCode(today.value, id)]
  const yesterday = dailyCode(previousDay(today.value), id)
  const finished = (c) => Object.values(c?.results ?? {}).filter((r) => hasFinished(r, usual.rounds)).length
  const mine = board?.results?.[ch.uid]
  /** Closed already: a daily made before days followed each player's own midnight can close sooner. */
  const closed = board?.closesAt <= now.value
  const done = closed || hasFinished(mine, usual.rounds)
  return {
    id, name, closed, done,
    settings: board?.settings ?? usual,
    finished: finished(board),
    streak: streakNow(streakOf(player.saved, id), today.value),
    // What the button does, or '' if there's nothing left to play or see.
    action: done ? (closed && !finished(board) ? '' : 'Scores') : mine ? 'Carry on' : 'Play',
    yesterday: finished(boards.value[yesterday]) ? yesterday : '',
  }
}))
</script>

<template>
  <DailyLayout title="The Daily" label="Today's dailies" :games="games" :disabled="!!ch.busy" :outlined="outlined" @go="ch.openDaily">
    <template #daily="{ game }">
      <p :class="ui.muted">Same places for everyone · {{ formatCountdown(nextMidnight(now) - now) }} left · {{ game.closed ? 'closed · ' : '' }}{{ game.finished }} finished</p>
    </template>
    <template #more="{ game }">
      <button v-if="game.yesterday" type="button" :class="ui.btn" :disabled="!!ch.busy" @click="ch.open(game.yesterday)">Yesterday's results</button>
    </template>
    <template #featured="{ game }">
      <p :class="ui.muted">
        {{ game.closed ? 'closed · ' : '' }}{{ game.finished }} finished<template v-if="game.yesterday"> ·
          <button type="button" :class="[ui.tapLink, 'underline']" :disabled="!!ch.busy" :aria-label="`Yesterday's results: ${game.name}`" @click="ch.open(game.yesterday)">Yesterday</button></template>
      </p>
    </template>
  </DailyLayout>
</template>
