<script setup>
import { formatClock } from '../lib/movement'

/** A No move round's sum: distance score × speed = score. Shows nothing for other rounds. */
defineProps({ round: { type: Object, required: true }, short: Boolean })
</script>

<template>
  <template v-if="round?.multiplier != null">
    <template v-if="short">{{ formatClock(round.seconds) }} · ×{{ round.multiplier.toFixed(2) }}</template>
    <template v-else>
      {{ round.distanceScore.toLocaleString() }} × {{ round.multiplier.toFixed(2) }} speed =
      {{ round.score.toLocaleString() }} · guessed in {{ formatClock(round.seconds) }}
    </template>
  </template>
</template>
