<script setup>
import { computed, ref } from 'vue'

/**
 * Stacked columns over time, with a tooltip on hover or focus and the same
 * numbers as a table underneath. `buckets` are days ("2026-12-15") or months
 * ("2026-12"); each series reads its value from bucket[series.key].
 */
const props = defineProps({
  title: { type: String, required: true },
  buckets: { type: Array, required: true },
  series: { type: Array, required: true },
})

const active = ref(null)
const total = (b) => props.series.reduce((s, x) => s + b[x.key], 0)

/** A round number at or above the tallest column, always even so the middle line is whole. */
const top = computed(() => {
  const max = Math.max(...props.buckets.map(total))
  if (max <= 4) return 4
  const step = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 6, 8, 10].map((n) => n * step).find((n) => n >= max && n % 2 === 0)
})

function label(key, long) {
  const month = key.length === 7
  return new Date(`${month ? `${key}-01` : key}T00:00:00Z`).toLocaleDateString(undefined, {
    timeZone: 'UTC', month: 'short', ...(month ? { year: 'numeric' } : { day: 'numeric' }), ...(long && !month && { weekday: 'short' }),
  })
}
const summary = (b) =>
  `${label(b.key, true)}: ${props.series.map((s) => `${b[s.key].toLocaleString()} ${s.name.toLowerCase()}`).join(', ')}`
/** Keeps the tooltip inside the chart at both ends. */
const tipStyle = computed(() => {
  const at = ((active.value + 0.5) / props.buckets.length) * 100
  return { left: `${at}%`, transform: `translateX(-${at}%)` }
})
</script>

<template>
  <figure>
    <figcaption class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h3 class="font-semibold">{{ title }}</h3>
      <ul v-if="series.length > 1" class="flex gap-3 text-[0.8rem]">
        <li v-for="s in series" :key="s.key" class="flex items-center gap-1.5">
          <span class="size-2.5 rounded-[3px]" :style="{ background: s.color }"></span>{{ s.name }}
        </li>
      </ul>
    </figcaption>
    <div class="mt-3 flex gap-2">
      <div class="flex h-36 flex-col justify-between text-right text-[0.75rem] leading-none text-[#6b7280] tabular-nums" aria-hidden="true">
        <span>{{ top.toLocaleString() }}</span><span>{{ (top / 2).toLocaleString() }}</span><span>0</span>
      </div>
      <div class="relative h-36 min-w-0 flex-1 py-[0.35rem]" @pointerleave="active = null">
        <div class="pointer-events-none absolute inset-x-0 inset-y-[0.35rem] flex flex-col justify-between" aria-hidden="true">
          <span v-for="n in 3" :key="n" class="h-px bg-[#e5e0cf]"></span>
        </div>
        <div class="relative flex h-full">
          <div
            v-for="(b, i) in buckets"
            :key="b.key"
            tabindex="0"
            role="img"
            :aria-label="summary(b)"
            class="flex h-full min-w-0 flex-1 flex-col justify-end px-px outline-none"
            :class="active === i && 'bg-ink/5'"
            @pointerenter="active = i"
            @focus="active = i"
            @blur="active = null"
          >
            <div
              v-if="total(b)"
              class="mx-auto flex w-full max-w-6 flex-col-reverse gap-0.5"
              :style="{ height: `${(total(b) / top) * 100}%` }"
            >
              <span
                v-for="s in series.filter((s) => b[s.key])"
                :key="s.key"
                class="min-h-0.5 last:rounded-t"
                :style="{ flex: `${b[s.key]} 1 0`, background: s.color }"
              ></span>
            </div>
          </div>
        </div>
        <div
          v-if="active !== null && buckets[active]"
          class="pointer-events-none absolute bottom-full z-1 rounded-lg bg-white px-3 py-2 text-[0.8rem] whitespace-nowrap shadow-[0_4px_16px_rgb(0_0_0/0.2)]"
          :style="tipStyle"
        >
          <p class="text-[#6b7280]">{{ label(buckets[active].key, true) }}</p>
          <p v-for="s in series" :key="s.key" class="flex items-center gap-1.5">
            <span class="h-0.5 w-3" :style="{ background: s.color }"></span>
            <b>{{ buckets[active][s.key].toLocaleString() }}</b> {{ s.name }}
          </p>
        </div>
      </div>
    </div>
    <div class="mt-1 flex justify-between pl-8 text-[0.75rem] text-[#6b7280]" aria-hidden="true">
      <span>{{ label(buckets[0].key) }}</span>
      <span v-if="buckets.length > 1">{{ label(buckets[buckets.length - 1].key) }}</span>
    </div>
    <details class="mt-2 text-[0.8rem]">
      <summary class="cursor-pointer text-[#6b7280]">Show as a table</summary>
      <div class="mt-1 max-h-60 overflow-auto">
        <table class="w-full tabular-nums">
          <thead>
            <tr class="text-left text-[#6b7280]">
              <th class="font-normal">Date</th>
              <th v-for="s in series" :key="s.key" class="text-right font-normal">{{ s.name }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in [...buckets].reverse()" :key="b.key">
              <td>{{ label(b.key) }}</td>
              <td v-for="s in series" :key="s.key" class="text-right">{{ b[s.key].toLocaleString() }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  </figure>
</template>
