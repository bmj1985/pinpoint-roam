<script setup>
import { computed } from 'vue'
import { formatClock } from '../lib/movement'

/**
 * A No move round's sum: distance score, plus any bonuses, × speed = score.
 * Shows nothing for other rounds.
 */
const props = defineProps({
  round: { type: Object, required: true },
  region: { type: String, default: 'world' },
  short: Boolean,
})
const bonus = computed(() => (props.round.continentBonus ?? 0) + (props.round.countryBonus ?? 0))
const place = computed(() => (props.region === 'usa' ? 'right state' : 'right country'))
</script>

<template>
  <template v-if="round?.multiplier != null">
    <template v-if="short">
      <template v-if="bonus">+{{ bonus }} · </template>{{ formatClock(round.seconds) }} · ×{{ round.multiplier.toFixed(2) }}
    </template>
    <template v-else>
      <template v-if="bonus">(</template>{{ round.distanceScore.toLocaleString() }}
      <template v-if="round.continentBonus">+ {{ round.continentBonus }} right continent</template>
      <template v-if="round.countryBonus"> + {{ round.countryBonus }} {{ place }}</template>
      <template v-if="bonus">)</template>
      × {{ round.multiplier.toFixed(2) }} speed = {{ round.score.toLocaleString() }}
      <br />Guessed in {{ formatClock(round.seconds) }}
    </template>
  </template>
</template>
