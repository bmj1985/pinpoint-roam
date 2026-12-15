<script setup>
import { computed } from 'vue'
import { formatClock } from '../lib/movement'

/**
 * A No move round's sum: distance score × speed, less any penalties = score.
 * Older challenges have bonuses instead, added before speed.
 * Shows nothing for other rounds.
 */
const props = defineProps({
  round: { type: Object, required: true },
  region: { type: String, default: 'world' },
  short: Boolean,
})
const bonus = computed(() => (props.round.continentBonus ?? 0) + (props.round.countryBonus ?? 0))
const penalty = computed(() => (props.round.continentPenalty ?? 0) + (props.round.countryPenalty ?? 0))
const place = computed(() => (props.region === 'usa' ? 'state' : 'country'))
</script>

<template>
  <template v-if="round?.multiplier != null">
    <template v-if="short">
      <template v-if="bonus">+{{ bonus }} · </template><template v-if="penalty">−{{ penalty }} · </template>{{ formatClock(round.seconds) }} · ×{{ round.multiplier.toFixed(2) }}
    </template>
    <template v-else>
      <template v-if="bonus">(</template>{{ round.distanceScore.toLocaleString() }}
      <template v-if="round.continentBonus">+ {{ round.continentBonus }} right continent</template>
      <template v-if="round.countryBonus"> + {{ round.countryBonus }} right {{ place }}</template>
      <template v-if="bonus">)</template>
      × {{ round.multiplier.toFixed(2) }} speed
      <template v-if="round.countryPenalty"> − {{ round.countryPenalty }} wrong {{ place }}</template>
      <template v-if="round.continentPenalty"> − {{ round.continentPenalty }} wrong continent</template>
      = {{ round.score.toLocaleString() }}<template v-if="penalty && !round.score"> (the lowest a round can go)</template>
      <br />Guessed in {{ formatClock(round.seconds) }}
    </template>
  </template>
</template>
