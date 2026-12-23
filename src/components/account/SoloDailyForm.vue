<script setup>
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import { formLimit } from '../../lib/movement'
import { describeSetup, sameSetup, soloSettings } from '../../lib/soloDaily'
import { useSoloDailyStore } from '../../stores/soloDaily'
import ScoringField from '../ScoringField.vue'
import TimeLimitField from '../TimeLimitField.vue'
import { ui } from '../../lib/ui'

/** The time limit and scoring of "Your daily". Its places are the same for everyone. */
const solo = useSoloDailyStore()
onUnmounted(solo.show())
const form = reactive({ noLimit: false, minutes: 5, speed: false })
/** The form as settings. Speed can't count without a limit. */
const wanted = computed(() => {
  const timeLimit = formLimit(form)
  return soloSettings({ timeLimit, speed: timeLimit > 0 && form.speed })
})
const changed = computed(() => !sameSetup(wanted.value, solo.chosen))
const saving = ref(false)
const saved = ref(false)
const error = ref('')
// Shows what's saved, once it arrives and if another device changes it.
watch(() => describeSetup(solo.chosen), () => {
  const { timeLimit, speed } = solo.chosen
  Object.assign(form, { noLimit: !timeLimit, minutes: timeLimit / 60 || form.minutes, speed })
}, { immediate: true })
watch(changed, (is) => is && (saved.value = false))

async function save() {
  saving.value = true
  error.value = ''
  try {
    await solo.choose(wanted.value)
    saved.value = true
  } catch {
    error.value = "Your daily's settings couldn't be saved. Please try again."
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <fieldset :class="ui.box">
    <legend :class="ui.legend">Your daily</legend>
    <p class="first-letter:uppercase">{{ describeSetup(solo.chosen) }}</p>
    <details>
      <summary class="cursor-pointer font-semibold">Change</summary>
      <form class="mt-2 grid gap-[0.7rem]" @submit.prevent="save">
        <TimeLimitField v-model:no-limit="form.noLimit" v-model:minutes="form.minutes" :rounds="5" />
        <ScoringField v-if="!form.noLimit" v-model="form.speed" />
        <button :class="ui.btnPrimary" :disabled="saving || !changed">Save</button>
        <p v-if="saved" role="status" :class="[ui.small, 'font-semibold text-brand']">Saved</p>
        <p v-if="error" role="alert" :class="[ui.small, 'text-urgent']">{{ error }}</p>
        <p :class="[ui.muted, ui.small]">
          <template v-if="solo.mine">You've started today's, so a change applies from tomorrow.</template>
          Your streak carries on. Average and best are kept for each choice.
        </p>
      </form>
    </details>
  </fieldset>
</template>
