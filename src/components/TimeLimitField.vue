<script setup>
import { computed, ref, watch } from 'vue'
import { clampMinutes, MAX_MINUTES, MIN_MINUTES, QUICK_MINUTES, roundsTotal } from '../lib/movement'
import { ui } from '../lib/ui'

/**
 * The "Time per round" setting: a "No limit" switch, or whole minutes from 1 to
 * 180 typed in the box or picked with one tap. What's typed out of range is
 * changed to fit, with a note, so the form never blocks.
 */
const props = defineProps({ rounds: { type: [Number, String], required: true } })
const noLimit = defineModel('noLimit', { type: Boolean, required: true })
const minutes = defineModel('minutes', { type: [Number, String], required: true })

const typed = ref(String(minutes.value))
const note = ref('')
// A quick pick or the Movement setting changes the minutes: show them, unless they're what's being typed.
watch(minutes, (m) => {
  if (clampMinutes(typed.value, m).minutes !== Number(m)) typed.value = String(m)
})

function onInput() {
  note.value = ''
  minutes.value = clampMinutes(typed.value, Number(minutes.value)).minutes
}
function onChange() {
  const kept = clampMinutes(typed.value, Number(minutes.value))
  minutes.value = kept.minutes
  typed.value = String(kept.minutes)
  note.value = kept.note
}
function pick(m) {
  note.value = ''
  minutes.value = m
  typed.value = String(m)
}
const total = computed(() => roundsTotal(Number(props.rounds), Number(minutes.value) * 60))
</script>

<template>
  <div class="grid gap-[0.3rem]">
    <div class="flex items-center gap-4 font-semibold">
      <span>Time per round</span>
      <label class="flex items-center gap-1.5 font-normal">
        <input v-model="noLimit" type="checkbox" class="size-4 accent-brand" />
        No limit
      </label>
    </div>
    <template v-if="!noLimit">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div class="flex items-center gap-2">
          <input
            v-model="typed"
            type="number"
            inputmode="numeric"
            :min="MIN_MINUTES"
            :max="MAX_MINUTES"
            step="1"
            aria-label="Minutes per round"
            :class="[ui.input, 'max-w-28']"
            @input="onInput"
            @change="onChange"
          />
          <span>minutes</span>
        </div>
        <div role="group" aria-label="Quick picks" class="flex flex-wrap gap-1">
          <button
            v-for="m in QUICK_MINUTES"
            :key="m"
            type="button"
            :aria-pressed="Number(minutes) === m"
            :class="[
              'rounded-full border px-2 py-0.5 text-[0.85rem] font-semibold pointer-coarse:px-3 pointer-coarse:py-2',
              Number(minutes) === m ? 'border-brand bg-brand text-white' : 'border-[#d1d5db] bg-white text-ink',
            ]"
            @click="pick(m)"
          >
            {{ m }} min
          </button>
        </div>
      </div>
      <p :class="[ui.muted, ui.small]">{{ total }}</p>
      <p v-if="note" :class="[ui.small, 'text-urgent']" role="status">{{ note }}</p>
    </template>
  </div>
</template>
