<script setup>
import { computed, onUnmounted, shallowRef, watch } from 'vue'
import { reign, reignGoesOn, titleNote } from '../../lib/champ'
import { dailyCode, FIRST_DAILY, previousDay, TRACKS } from '../../lib/daily'
import { database, getDb } from '../../lib/firebase'
import { shortName } from '../../lib/playerNames'
import { ui } from '../../lib/ui'
import { useChallengeStore } from '../../stores/challenge'

/**
 * The reigning champ of one of the day's games: whoever won it yesterday, with "3× title holder" after a run of wins
 * on days in a row. A shared first place names everyone in it. It opens yesterday's board, and shows nothing if nobody
 * finished yesterday. Never animated: motion makes some people sick.
 */
const props = defineProps({
  track: { type: String, required: true },
  /** Today, in the player's time zone. */
  today: { type: String, required: true },
  /** In a featured game's row: only the crown, the names and "3×", as a link on the row's last line. */
  short: Boolean,
})
const ch = useChallengeStore()
/** As far back as a run is counted. */
const LONGEST_REIGN = 60
const { rounds } = TRACKS[props.track].settings
/** The game's boards from yesterday back, newest first: yesterday's is watched, and each one before it is fetched only while the champ's run reaches that far. */
const boards = shallowRef([])

// Only shown to someone signed in, so the database functions are loaded (see firebase.js).
const { get, onValue, ref: dbRef } = database
const board = (day) => dbRef(getDb(), `challenges/${dailyCode(day, props.track)}`)
let stop = () => {}
let watching = 0
watch(() => props.today, (today) => {
  stop()
  const mine = ++watching
  boards.value = []
  stop = onValue(board(previousDay(today)), async (snap) => {
    let past = [snap.val()]
    boards.value = past
    for (let day = previousDay(previousDay(today)); day >= FIRST_DAILY && past.length < LONGEST_REIGN && reignGoesOn(past, rounds); day = previousDay(day)) {
      const older = await get(board(day)).catch(() => null)
      if (mine !== watching || boards.value[0] !== past[0]) return // a newer day, or yesterday's board changed meanwhile
      past = [...past, older?.val() ?? null]
      boards.value = past
    }
  }, () => {})
}, { immediate: true })
onUnmounted(() => {
  watching++
  stop()
})

const champs = computed(() => reign(boards.value, rounds).map((c) => ({ ...c, name: shortName(c.name), note: titleNote(c.titles) })))
const title = computed(() => (champs.value.length > 1 ? 'Reigning champs' : 'Reigning champ'))
const label = computed(() => `${title.value}: ${champs.value.map((c) => [c.name, c.note].filter(Boolean).join(', ')).join(' and ')}; opens yesterday's results`)
</script>

<template>
  <button
    v-if="champs.length"
    type="button"
    :class="[short ? [ui.tapLink, 'text-left text-ink'] : 'min-h-10 justify-self-center rounded-lg px-2 text-[0.95rem] low:min-h-8', 'disabled:opacity-55']"
    :disabled="!!ch.busy"
    :aria-label="label"
    @click="ch.open(dailyCode(previousDay(today), track))"
  >
    <span aria-hidden="true">👑 </span><template v-if="!short">{{ title }}: </template>
    <template v-for="(c, i) in champs" :key="c.id"><template v-if="i"> &amp; </template><b>{{ c.name }}</b><template v-if="c.note"><template v-if="short">&nbsp;{{ c.titles }}×</template><template v-else> · <span class="whitespace-nowrap">{{ c.note }}</span></template></template></template>
  </button>
</template>
