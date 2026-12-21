<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { DAILY_SETTINGS } from '../../lib/daily'
import { capBlocks, checkCap } from '../../lib/capState'
import { useTodaysDaily } from '../../lib/todaysDaily'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'

/**
 * On a finished challenge, sends a player who was invited to it on to today's
 * daily. Not shown once they've finished that, or when the day's map loads
 * are used up.
 */
const emit = defineEmits(['toggle'])
const ch = useChallengeStore()
const { loaded, mine, closed, done, streak } = useTodaysDaily()

const capChecked = ref(false)
onMounted(async () => {
  await checkCap()
  capChecked.value = true
})
const shown = computed(() => loaded.value && capChecked.value && !done.value && !closed.value && !capBlocks())
// Once it's on the page or gone, as the leaderboard's card has changed height.
watch(shown, () => emit('toggle'), { flush: 'post' })
</script>

<template>
  <!-- Whole-pixel heights, so the buttons pinned below it on a phone don't shift by half a pixel as the page scrolls. -->
  <section v-if="shown" aria-label="Today's daily" class="grid justify-items-center gap-2 rounded-xl bg-brand p-3 text-center text-white">
    <p :class="[ui.small, 'leading-4 font-semibold text-balance']">
      <template v-if="streak">Keep your 🔥 {{ streak }}-day streak going with today's daily.</template>
      <template v-else>Today's daily is open: {{ DAILY_SETTINGS.rounds }} rounds, the same places for everyone.</template>
    </p>
    <button :class="[ui.btn, 'h-[42px] leading-none']" :disabled="!!ch.busy" @click="ch.openDaily()">{{ mine ? 'Finish' : 'Play' }} today's daily</button>
  </section>
</template>
