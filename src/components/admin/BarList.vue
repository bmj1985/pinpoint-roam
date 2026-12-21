<script setup>
import { computed } from 'vue'

/** Labelled horizontal bars, each with its count and share. */
const props = defineProps({
  title: { type: String, required: true },
  rows: { type: Array, required: true },
  color: { type: String, required: true },
  /** What the numbers count, for the note on hover. */
  of: { type: String, default: 'games' },
})
const total = computed(() => props.rows.reduce((s, r) => s + r.value, 0))
const max = computed(() => Math.max(1, ...props.rows.map((r) => r.value)))
</script>

<template>
  <div>
    <h3 class="font-semibold">{{ title }}</h3>
    <ul class="mt-2 grid gap-2 text-[0.85rem]">
      <li v-for="r in rows" :key="r.label" :title="total ? `${Math.round((r.value / total) * 100)}% of ${of}` : ''">
        <div class="flex justify-between gap-2">
          <span>{{ r.label }}</span><b class="tabular-nums">{{ r.value.toLocaleString() }}</b>
        </div>
        <div class="mt-1 h-2">
          <div v-if="r.value" class="h-full rounded-r" :style="{ width: `${(r.value / max) * 100}%`, background: color }"></div>
        </div>
      </li>
    </ul>
  </div>
</template>
