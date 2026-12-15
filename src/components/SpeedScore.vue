<script setup>
import { computed } from 'vue'
import { hasSum } from '../lib/geo'
import { formatClock } from '../lib/movement'

/**
 * A round's sum: distance score × speed, less any penalties = score.
 * Older challenges have bonuses instead, added before speed.
 * Speed is left out if it doesn't count. Shows nothing if there's no sum.
 */
const props = defineProps({
  round: { type: Object, required: true },
  region: { type: String, default: 'world' },
  short: Boolean,
})
const bonus = computed(() => (props.round.continentBonus ?? 0) + (props.round.countryBonus ?? 0))
const penalty = computed(() => (props.round.continentPenalty ?? 0) + (props.round.countryPenalty ?? 0))
const place = computed(() => (props.region === 'usa' ? 'state' : 'country'))
const timed = computed(() => props.round.multiplier != null)
const brief = computed(() =>
  [
    bonus.value && `+${bonus.value}`,
    penalty.value && `−${penalty.value}`,
    timed.value && `${formatClock(props.round.seconds)} · ×${props.round.multiplier.toFixed(2)}`,
  ].filter(Boolean).join(' · '),
)
</script>

<template>
  <template v-if="hasSum(round)">
    <template v-if="short">{{ brief }}</template>
    <template v-else>
      <template v-if="bonus">(</template>{{ round.distanceScore.toLocaleString() }}
      <template v-if="round.continentBonus">+ {{ round.continentBonus }} right continent</template>
      <template v-if="round.countryBonus"> + {{ round.countryBonus }} right {{ place }}</template>
      <template v-if="bonus">)</template>
      <template v-if="timed">× {{ round.multiplier.toFixed(2) }} speed</template>
      <template v-if="round.countryPenalty"> − {{ round.countryPenalty }} wrong {{ place }}</template>
      <template v-if="round.continentPenalty"> − {{ round.continentPenalty }} wrong continent</template>
      = {{ round.score.toLocaleString() }}<template v-if="penalty && !round.score"> (the lowest a round can go)</template>
      <template v-if="timed"><br />Guessed in {{ formatClock(round.seconds) }}</template>
    </template>
  </template>
</template>
