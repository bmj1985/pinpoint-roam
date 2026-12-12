<script setup>
import { computed } from 'vue'

/** A player's Google photo (or initial) and first name. The full name shows on hover. */
const props = defineProps({
  name: { type: String, default: '' },
  photoURL: { type: String, default: '' },
  size: { type: String, default: 'size-6' },
})
const firstName = computed(() => (props.name || 'Player').trim().split(/\s+/)[0])
</script>

<template>
  <span class="inline-flex min-w-0 items-center gap-[0.4rem] align-middle" :title="name">
    <img
      v-if="photoURL"
      :src="photoURL"
      alt=""
      referrerpolicy="no-referrer"
      class="flex-none rounded-full object-cover"
      :class="size"
    />
    <span
      v-else
      class="inline-grid flex-none place-items-center rounded-full bg-brand text-[0.7rem] font-bold text-white"
      :class="size"
    >{{ firstName.slice(0, 1).toUpperCase() }}</span>
    <span class="truncate">{{ firstName }}</span>
  </span>
</template>
