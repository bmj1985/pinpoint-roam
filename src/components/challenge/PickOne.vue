<script setup>
/** A row of small buttons with one picked. `choices` is { key: label }. */
defineProps({ choices: { type: Object, required: true } })
const picked = defineModel({ type: String })
</script>

<template>
  <div class="flex flex-wrap justify-center gap-2">
    <button
      v-for="(label, key) in choices"
      :key="key"
      type="button"
      :aria-pressed="picked === key"
      class="rounded-full border-2 px-3 py-1 text-[0.85rem] font-semibold"
      :class="picked === key ? 'border-brand bg-brand text-white' : 'border-ink bg-white'"
      @click="picked = key"
    >{{ label }}</button>
  </div>
</template>
