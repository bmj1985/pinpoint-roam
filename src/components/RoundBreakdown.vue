<script setup>
import { computed } from 'vue'
import { formatDistance, hasBonuses, hasPenalties } from '../lib/geo'
import { speedCounts } from '../lib/movement'
import { ui } from '../lib/ui'

/** One line per round, showing how its score was made up. Works for single player and challenge rounds. */
const props = defineProps({ rounds: { type: Array, required: true }, settings: { type: Object, required: true } })
const timed = computed(() => speedCounts(props.settings))
const bonuses = computed(() => hasBonuses(props.settings))
const penalties = computed(() => hasPenalties(props.settings))
/** Rounds where only distance counts get a simple list. */
const detailed = computed(() => timed.value || bonuses.value || penalties.value)
const penalty = (r) => (r.continentPenalty ?? 0) + (r.countryPenalty ?? 0)
const bonus = (r) => (r.continentBonus ?? 0) + (r.countryBonus ?? 0)
</script>

<template>
  <table :class="[ui.table, detailed && 'text-[0.9rem]']">
    <thead v-if="detailed">
      <tr :class="[ui.muted, ui.small]">
        <th class="text-left font-normal">Round</th>
        <th class="text-left font-normal">Away</th>
        <th class="text-right font-normal">Distance</th>
        <th v-if="bonuses" class="text-right font-normal">Bonus</th>
        <th v-if="timed" class="text-right font-normal">Speed</th>
        <th v-if="penalties" class="text-right font-normal">Penalty</th>
        <th class="text-right font-normal">Score</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(r, i) in rounds" :key="i">
        <td :class="ui.td">{{ detailed ? i + 1 : `Round ${i + 1}` }}</td>
        <td :class="ui.td">{{ r.distanceKm == null ? 'No guess' : formatDistance(r.distanceKm) }}</td>
        <template v-if="detailed">
          <td class="text-right">{{ r.distanceScore?.toLocaleString() ?? '–' }}</td>
          <td v-if="bonuses" class="text-right">{{ bonus(r) ? `+${bonus(r)}` : '–' }}</td>
          <td v-if="timed" class="text-right">{{ r.multiplier != null ? `×${r.multiplier.toFixed(2)}` : '–' }}</td>
          <td v-if="penalties" class="text-right">{{ penalty(r) ? `−${penalty(r)}` : '–' }}</td>
        </template>
        <td :class="ui.tdNum">{{ r.score.toLocaleString() }}</td>
      </tr>
    </tbody>
  </table>
</template>
