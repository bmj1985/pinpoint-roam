<script setup>
import { computed, ref, watch } from 'vue'
import { clampTime, QUICK_TIMES, roundsTotal, shortLimit, TIME_UNITS, unitOf } from '../lib/movement'
import { ui } from '../lib/ui'

/**
 * The "Time per round" setting: a "No limit" switch, or a time typed in the box,
 * in seconds or minutes, or picked with one tap. What's typed out of range is
 * changed to fit, with a note, so the form never blocks.
 */
const props = defineProps({ rounds: { type: [Number, String], required: true } })
const noLimit = defineModel('noLimit', { type: Boolean, required: true })
const seconds = defineModel('seconds', { type: Number, required: true })

const unit = ref(unitOf(seconds.value))
const inUnit = (s) => String(s / TIME_UNITS[unit.value].length)
const typed = ref(inUnit(seconds.value))
const note = ref('')
function show(s) {
  unit.value = unitOf(s)
  typed.value = inUnit(s)
}
const keep = () => clampTime(typed.value, unit.value, seconds.value)
// The Movement setting changes the time too: show that, unless it's what's being typed.
watch(seconds, (s) => {
  if (keep().seconds !== s) show(s)
})

function onInput() {
  note.value = ''
  seconds.value = keep().seconds
}
function onChange() {
  const kept = keep()
  seconds.value = kept.seconds
  typed.value = inUnit(kept.seconds)
  note.value = kept.note
}
/** The number stays and its unit changes, e.g. from 30 minutes to 30 seconds. */
function onUnit() {
  if (!String(typed.value).trim()) typed.value = String(TIME_UNITS[unit.value].min)
  onChange()
}
function pick(s) {
  note.value = ''
  seconds.value = s
  show(s)
}
const total = computed(() => roundsTotal(Number(props.rounds), seconds.value))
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
            :min="TIME_UNITS[unit].min"
            :max="TIME_UNITS[unit].max"
            step="1"
            :aria-label="unit === 'seconds' ? 'Seconds per round' : 'Minutes per round'"
            :class="[ui.input, 'max-w-20']"
            @input="onInput"
            @change="onChange"
          />
          <select v-model="unit" aria-label="Unit of time" :class="ui.input" @change="onUnit">
            <option v-for="(_, name) in TIME_UNITS" :key="name" :value="name">{{ name }}</option>
          </select>
        </div>
        <div role="group" aria-label="Quick picks" class="flex flex-wrap gap-1">
          <button
            v-for="s in QUICK_TIMES"
            :key="s"
            type="button"
            :aria-pressed="seconds === s"
            :class="[
              'rounded-full border px-2 py-0.5 text-[0.85rem] font-semibold pointer-coarse:px-3 pointer-coarse:py-2',
              seconds === s ? 'border-brand bg-brand text-white' : 'border-[#d1d5db] bg-white text-ink',
            ]"
            @click="pick(s)"
          >
            {{ shortLimit(s) }}
          </button>
        </div>
      </div>
      <p :class="[ui.muted, ui.small]">{{ total }}</p>
      <p v-if="note" :class="[ui.small, 'text-urgent']" role="status">{{ note }}</p>
    </template>
  </div>
</template>
