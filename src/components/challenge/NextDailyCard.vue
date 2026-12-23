<script setup>
import { onMounted, ref, watch } from 'vue'
import { dailyCode, dayIn } from '../../lib/daily'
import { capBlocks, checkCap } from '../../lib/capState'
import { pointToDaily } from '../../lib/dailyPointer'
import { database, getDb } from '../../lib/firebase'
import { CHALLENGES, push } from '../../lib/route'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'

/**
 * On a finished challenge, shows the player where The Daily is: its
 * button goes Home rather than to it, so they can find the next ones
 * themselves. Not once they've started today's, or when the day's map loads are used up.
 */
const emit = defineEmits(['toggle'])
const ch = useChallengeStore()
const shown = ref(false)
onMounted(async () => {
  const mine = database.ref(getDb(), `challenges/${dailyCode(dayIn())}/results/${ch.uid}`)
  // If it can't be told whether they've started it, nothing is said.
  const [started] = await Promise.all([database.get(mine).then((snap) => snap.exists(), () => true), checkCap()])
  shown.value = !started && !capBlocks()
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
  <section v-if="shown" aria-label="The Daily" class="grid justify-items-center gap-2 rounded-xl bg-brand p-3 text-center text-white">
    <p :class="[ui.small, 'leading-4 font-semibold text-balance']">
      There's a new Daily every day on the Home screen, with the same places for everyone.
    </p>
    <button :class="[ui.btn, 'h-[42px] leading-none']" @click="goHome">Go Home to play</button>
  </section>
</template>
