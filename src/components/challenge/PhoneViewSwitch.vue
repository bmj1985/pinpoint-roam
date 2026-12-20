<script setup>
/** On a phone: the leaderboard, or the map of the round's pins, one at a time. */
const shown = defineModel({ type: String, required: true })
const VIEWS = [
  ['board', 'Leaderboard'],
  ['map', 'Map'],
]
</script>

<template>
  <div role="group" aria-label="Show" class="mx-auto flex w-fit gap-1 rounded-full bg-[#e5e7eb] p-1">
    <button
      v-for="[view, label] in VIEWS"
      :key="view"
      :aria-pressed="shown === view"
      class="rounded-full px-4 py-1 text-[0.9rem] font-semibold"
      :class="shown === view ? 'bg-brand text-white' : 'text-ink'"
      @click="shown = view"
    >
      {{ label }}
    </button>
  </div>
</template>
