<script setup>
import { computed, ref, watch } from 'vue'
import { clampRounds, mostRounds, QUICK_ROUNDS } from '../lib/rounds'
import { ui } from '../lib/ui'

/**
 * The "Rounds" setting: a number typed in the box, or picked with one tap, up to one
 * round per country for the region and movement chosen. What's typed out of range is
 * changed to fit, with a note, and so is a number that other settings make too high.
 */
const props = defineProps({ region: { type: String, required: true }, movement: { type: String, required: true } })
const rounds = defineModel({ type: Number, required: true })

const typed = ref(String(rounds.value))
const note = ref('')
const most = computed(() => mostRounds(props.region, props.movement))
const keep = () => clampRounds(typed.value, props, rounds.value)

function onInput() {
  note.value = ''
  rounds.value = keep().rounds
}
function onChange() {
  const kept = keep()
  rounds.value = kept.rounds
  typed.value = String(kept.rounds)
  note.value = kept.note
}
function pick(n) {
  typed.value = String(n)
  onChange()
}
watch(most, onChange, { immediate: true })
</script>

<template>
  <div class="grid gap-[0.3rem]">
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1.5">
      <label class="grid gap-[0.3rem] font-semibold">
        Rounds
        <input
          v-model="typed"
          type="number"
          inputmode="numeric"
          min="1"
          :max="most"
          step="1"
          :class="[ui.input, 'max-w-16']"
          @input="onInput"
          @change="onChange"
        />
      </label>
      <div role="group" aria-label="Common choices" class="flex flex-wrap gap-1 self-end pb-1.5 pointer-coarse:pb-0">
        <button
          v-for="n in [...QUICK_ROUNDS.filter((q) => q < most), most]"
          :key="n"
          type="button"
          :aria-pressed="rounds === n"
          :class="[
            'rounded-full border px-2 py-0.5 text-[0.85rem] font-semibold pointer-coarse:px-3 pointer-coarse:py-2',
            rounds === n ? 'border-brand bg-brand text-white' : 'border-[#d1d5db] bg-white text-ink',
          ]"
          @click="pick(n)"
        >
          {{ n === most ? `Max ${n}` : n }}
        </button>
      </div>
    </div>
    <p v-if="note" :class="[ui.small, 'text-urgent']" role="status">{{ note }}</p>
  </div>
</template>
