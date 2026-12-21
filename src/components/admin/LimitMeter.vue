<script setup>
import { computed } from 'vue'

/** How much of a limit is used. Near the limit it says so in words, not only in colour. */
const props = defineProps({
  label: { type: String, required: true },
  value: { type: Number, required: true },
  limit: { type: Number, required: true },
  /** Where the loads came from, { live, dev }. Not shown while dev is unknown. */
  split: { type: Object, default: null },
  /** What would be used by now if every day used the same. */
  pace: { type: Number, default: null },
})
const share = computed(() => (props.limit ? props.value / props.limit : 1))
const state = computed(() =>
  share.value >= 1 ? { text: '⚠ Limit reached', bar: 'bg-urgent', track: 'bg-urgent/15' }
  : share.value >= 0.75 ? { text: '⚠ Getting close', bar: 'bg-accent', track: 'bg-accent/20' }
  : { text: '', bar: 'bg-brand', track: 'bg-brand/15' },
)
const paceText = computed(() => {
  const gap = props.value - props.pace
  const where = gap ? `${Math.abs(gap).toLocaleString()} ${gap < 0 ? 'under' : 'over'}` : 'Right on'
  return `${where} an even pace (${props.pace.toLocaleString()} by now)`
})
</script>

<template>
  <div>
    <p class="text-[0.85rem]">{{ label }}</p>
    <p>
      <b class="text-[1.4rem]">{{ value.toLocaleString() }}</b>
      <span class="text-[0.85rem] text-[#6b7280]"> of {{ limit.toLocaleString() }}</span>
      <b v-if="state.text" class="ml-2 text-[0.8rem]">{{ state.text }}</b>
    </p>
    <div class="relative">
      <div
        class="mt-1 h-2 overflow-hidden rounded-full" :class="state.track"
        role="meter" :aria-label="label" aria-valuemin="0" :aria-valuemax="limit" :aria-valuenow="value"
      >
        <div class="h-full rounded-full" :class="state.bar" :style="{ width: `${Math.min(100, share * 100)}%` }"></div>
      </div>
      <!-- The line sticks out of the bar, so it shows on the filled part too. -->
      <div v-if="pace !== null" aria-hidden="true" class="absolute -top-1 h-4 w-0.5 -translate-x-1/2 bg-[#1f2937]" :style="{ left: `${Math.min(100, (pace / limit) * 100)}%` }"></div>
    </div>
    <p v-if="pace !== null" class="mt-1.5 text-[0.85rem]">{{ paceText }}</p>
    <p v-if="split && split.dev !== null" class="mt-1 text-[0.85rem] text-[#6b7280]">
      Live site {{ split.live.toLocaleString() }} · Development {{ split.dev.toLocaleString() }}
    </p>
  </div>
</template>
