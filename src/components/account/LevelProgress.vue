<script setup>
import { ui } from '../../lib/ui'

/** How far a badge with levels has come: a bar to the next level, the count, and when the level was earned. */
defineProps({ track: { type: Object, required: true }, earned: { type: String, default: '' } })
const number = new Intl.NumberFormat('en-US')
</script>

<template>
  <span class="block">
    <span
      v-if="track.next"
      role="progressbar"
      :aria-label="`${track.name}, to ${track.next.level}`"
      :aria-valuenow="Math.min(track.count, track.next.at)"
      aria-valuemin="0"
      :aria-valuemax="track.next.at"
      class="my-1 block h-2 overflow-hidden rounded-full bg-[#e5e0cf]"
    >
      <span class="block h-full rounded-full bg-brand" :style="{ width: `${Math.min(100, (100 * track.count) / track.next.at)}%` }" />
    </span>
    <span :class="[ui.small, 'block']">
      {{ number.format(track.count) }}<template v-if="track.next"> of {{ number.format(track.next.at) }} to {{ track.next.level }}</template><template v-if="earned"> · Earned {{ earned }}</template>
    </span>
  </span>
</template>
