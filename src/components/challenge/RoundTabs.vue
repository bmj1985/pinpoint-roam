<script setup>
import { switchTab } from '../../lib/keys'
import { LONG_GAME } from '../../lib/rounds'
import { ui } from '../../lib/ui'

/** The leaderboard's R1, R2 … Final tabs, or a menu of them for a long game. The model is a round's index, or -1 for Final. */
defineProps({ rounds: { type: Number, required: true } })
const shown = defineModel({ type: Number, required: true })
const look = 'min-w-11 rounded-full border px-[0.6rem] py-[0.2rem] text-[0.85rem] font-semibold pointer-coarse:py-[0.4rem]'
const on = 'border-brand bg-brand text-white'
const off = 'border-[#d1d5db] bg-white'
</script>

<template>
  <select v-if="rounds > LONG_GAME" v-model="shown" aria-label="Leaderboard for" :class="[ui.input, 'mx-auto block max-w-40']">
    <option :value="-1">Final</option>
    <option v-for="i in rounds" :key="i" :value="i - 1">Round {{ i }}</option>
  </select>
  <div v-else role="tablist" @keydown="switchTab" aria-label="Leaderboard for" class="flex flex-wrap justify-center gap-1">
    <button
      v-for="i in rounds"
      :key="i"
      role="tab"
      :aria-selected="shown === i - 1"
      :title="`Round ${i}`"
      :class="[look, shown === i - 1 ? on : off]"
      @click="shown = i - 1"
    >
      R{{ i }}
    </button>
    <button role="tab" :aria-selected="shown === -1" :class="[look, shown === -1 ? on : off]" @click="shown = -1">Final</button>
  </div>
</template>
