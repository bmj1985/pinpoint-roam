<script setup>
import { onMounted, ref, watch } from 'vue'
import { dailyCode, dayIn, TRACK_IDS } from '../../lib/daily'
import { capBlocks, checkCap } from '../../lib/capState'
import { pointToDaily } from '../../lib/dailyPointer'
import { database, getDb } from '../../lib/firebase'
import { CHALLENGES, push } from '../../lib/route'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'

/**
 * On a finished challenge, shows the player where the dailies are: its
 * button goes Home rather than to one of them, so they can find the next ones
 * themselves. Not once they've started any of today's, or when the day's map loads are used up.
 */
const emit = defineEmits(['toggle'])
const ch = useChallengeStore()
const shown = ref(false)
onMounted(async () => {
  const mine = (track) => database.ref(getDb(), `challenges/${dailyCode(dayIn(), track)}/results/${ch.uid}`)
  // If it can't be told whether they've started one, nothing is said.
  const started = (track) => database.get(mine(track)).then((snap) => snap.exists(), () => true)
  const [any] = await Promise.all([Promise.all(TRACK_IDS.map(started)), checkCap()])
  shown.value = !any.includes(true) && !capBlocks()
})

/** Home, even when the Back button below would go to another page. */
function goHome() {
  pointToDaily()
  ch.unload()
  push(CHALLENGES)
}
// Once it's on the page, as the leaderboard's card has changed height.
watch(shown, () => emit('toggle'), { flush: 'post' })
</script>

<template>
  <!-- Whole-pixel heights, so the buttons pinned below it on a phone don't shift by half a pixel as the page scrolls. -->
  <section v-if="shown" aria-label="Today's dailies" class="grid justify-items-center gap-2 rounded-xl bg-brand p-3 text-center text-white">
    <p :class="[ui.small, 'leading-4 font-semibold text-balance']">
      There are three new dailies every day on the Home screen, with the same places for everyone.
    </p>
    <button :class="[ui.btn, 'h-[42px] leading-none']" @click="goHome">Go Home to play</button>
  </section>
</template>
