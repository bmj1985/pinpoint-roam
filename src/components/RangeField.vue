<script setup>
/** A slider in a row of its parent's three columns: its name, the slider, and `text`, its value in words. */
defineProps({ label: { type: String, required: true }, text: { type: String, required: true }, max: { type: Number, required: true }, step: { type: Number, default: 1 } })
const value = defineModel({ type: Number, required: true })
</script>

<template>
  <label class="contents">
    <span>{{ label }}</span>
    <input v-model.number="value" type="range" class="h-6 w-full accent-brand lg:h-5" min="0" :max="max" :step="step" :aria-valuetext="text" />
    <b class="text-right" aria-hidden="true">{{ text }}</b>
  </label>
</template>
