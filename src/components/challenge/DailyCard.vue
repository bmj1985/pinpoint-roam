<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { database, getDb } from '../../lib/firebase'
import { dailyCode, dayIn, nextMidnight, previousDay, TRACK_IDS, TRACKS } from '../../lib/daily'
import { takePointer } from '../../lib/dailyPointer'
import { speedCounts } from '../../lib/movement'
import { hasFinished } from '../../lib/roundRankings'
import { formatCountdown } from '../../lib/time'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'
import { usePlayerStore } from '../../stores/player'
import { streakNow } from '../../lib/badges'

/** Today's dailies at the top of the Challenge tab, one line a track, each with yesterday's board. */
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
/** One streak for all the tracks: finishing any of them keeps it. */
const streak = computed(() => streakNow(player.saved.streak, today.value))
const tracks = computed(() => TRACK_IDS.map((id) => {
  const { icon, name, settings: usual } = TRACKS[id]
  const board = boards.value[dailyCode(today.value, id)]
  const yesterday = dailyCode(previousDay(today.value), id)
  const settings = board?.settings ?? usual
  const finished = (c) => Object.values(c?.results ?? {}).filter((r) => hasFinished(r, usual.rounds)).length
  const mine = board?.results?.[ch.uid]
  /** Closed already: a daily made before days followed each player's own midnight can close sooner. */
  const closed = board?.closesAt <= now.value
  const done = closed || hasFinished(mine, usual.rounds)
  return {
    id, icon, name, closed,
    about: `${settings.rounds} rounds × ${settings.timeLimit / 60} min`,
    speed: speedCounts(settings),
    finished: finished(board),
    // What the button does, or '' if there's nothing left to play or see.
    action: done ? (closed && !finished(board) ? '' : 'Scores') : mine ? 'Carry on' : 'Play',
    yesterday: finished(boards.value[yesterday]) ? yesterday : '',
  }
}))
</script>

<template>
  <fieldset :class="[ui.box, ui.dailyBox, 'lg:flex lg:flex-col', outlined && 'outline-4 outline-offset-2 outline-brand']">
    <legend :class="[ui.legend, ui.dailyLegend]">Today's dailies</legend>
    <p :class="[ui.small, ui.muted]">Same places for everyone · {{ formatCountdown(nextMidnight(now) - now) }} left</p>
    <p v-if="streak" class="font-semibold">🔥 {{ streak }} {{ streak === 1 ? 'day' : 'days' }} in a row</p>
    <ul class="grid lg:grow lg:content-evenly">
      <li v-for="t in tracks" :key="t.id" role="group" :aria-label="t.name" class="flex items-center gap-3 border-t border-[#e5e0cf] py-3 text-left low:py-2">
        <span class="w-9 flex-none text-center text-[1.7rem] leading-none" aria-hidden="true">{{ t.icon }}</span>
        <div :class="['min-w-0 grow', ui.small]">
          <p class="text-[1.05rem] font-bold">{{ t.name }}</p>
          <p>{{ t.about }}<template v-if="t.speed"> · <span class="whitespace-nowrap">speed counts</span></template></p>
          <p :class="ui.muted">
            {{ t.closed ? 'closed · ' : '' }}{{ t.finished }} finished<template v-if="t.yesterday"> ·
              <button type="button" :class="[ui.tapLink, 'underline']" :disabled="!!ch.busy" :aria-label="`Yesterday's results: ${t.name}`" @click="ch.open(t.yesterday)">Yesterday</button></template>
          </p>
        </div>
        <button
          v-if="t.action"
          type="button"
          class="flex-none rounded-full border-2 px-3 py-1 text-[0.9rem] font-semibold disabled:opacity-55"
          :class="t.action === 'Scores' ? 'border-ink bg-white' : 'border-brand bg-brand text-white'"
          :disabled="!!ch.busy"
          :aria-label="`${t.action}: ${t.name}`"
          @click="ch.openDaily(t.id)"
        >{{ t.action }}</button>
      </li>
    </ul>
  </fieldset>
</template>
