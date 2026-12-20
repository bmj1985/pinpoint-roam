<script setup>
import { computed } from 'vue'
import { shortName } from '../../lib/playerNames'

/** A player's Google photo (or initial) and short name ("Brandon J."). The full name shows on hover. */
const props = defineProps({
  name: { type: String, default: '' },
  photoURL: { type: String, default: '' },
  size: { type: String, default: 'size-6' },
  /** Off for your own name, where the first name is enough. */
  lastInitial: { type: Boolean, default: true },
})
const shown = computed(() => shortName(props.name, { lastInitial: props.lastInitial }))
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
    >{{ shown.slice(0, 1).toUpperCase() }}</span>
    <span class="truncate">{{ shown }}</span>
  </span>
</template>
