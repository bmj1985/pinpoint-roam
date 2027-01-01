<script setup>
import { computed } from 'vue'
import { formatDistance, hasBonuses, hasLatitudeBonus, hasPenalties } from '../lib/geo'
import { speedCounts } from '../lib/movement'
import { LONG_GAME } from '../lib/rounds'
import { ui } from '../lib/ui'

/** One line per round, showing how its score was made up. Works for single player and challenge rounds. */
const props = defineProps({ rounds: { type: Array, required: true }, settings: { type: Object, required: true } })
const timed = computed(() => speedCounts(props.settings))
const bonuses = computed(() => hasBonuses(props.settings))
const penalties = computed(() => hasPenalties(props.settings))
const latitude = computed(() => hasLatitudeBonus(props.settings))
/** Rounds where only distance counts get a simple list. */
const detailed = computed(() => timed.value || bonuses.value || penalties.value)
const penalty = (r) => (r.continentPenalty ?? 0) + (r.countryPenalty ?? 0)
/** Penalties and the latitude bonus share a column, so the table fits a phone. */
const place = (r) =>
  [penalty(r) && `−${penalty(r)}`, r.latitudeBonus && `+${r.latitudeBonus}`].filter(Boolean).join(' ') || '–'
const bonus = (r) => (r.continentBonus ?? 0) + (r.countryBonus ?? 0)
</script>

<template>
  <!-- A long game's rounds scroll in a box of their own, so the buttons under them stay in reach. -->
  <div :class="rounds.length > LONG_GAME && 'my-2 max-h-72 overflow-y-auto overscroll-contain pr-2'" :tabindex="rounds.length > LONG_GAME ? 0 : undefined">
  <table :class="[ui.table, detailed && (latitude && timed ? 'text-[0.8rem]' : 'text-[0.9rem]')]">
    <thead v-if="detailed">
      <tr :class="[ui.muted, ui.small]">
        <th class="text-left font-normal"><span aria-label="Round">#</span></th>
        <th class="text-left font-normal">Away</th>
        <th class="text-right font-normal">Distance</th>
        <th v-if="bonuses" class="text-right font-normal">Bonus</th>
        <th v-if="timed" class="text-right font-normal">Speed</th>
        <th v-if="penalties" class="pl-2 text-right font-normal">{{ latitude ? 'Place' : 'Penalty' }}</th>
        <th class="pl-2 text-right font-normal">Score</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(r, i) in rounds" :key="i">
        <td :class="[ui.td, detailed && 'pr-2']">{{ detailed ? i + 1 : `Round ${i + 1}` }}</td>
        <td :class="ui.td">{{ r.distanceKm == null ? 'No guess' : formatDistance(r.distanceKm) }}</td>
        <template v-if="detailed">
          <td class="text-right">{{ r.distanceScore?.toLocaleString() ?? '–' }}</td>
          <td v-if="bonuses" class="text-right">{{ bonus(r) ? `+${bonus(r)}` : '–' }}</td>
          <td v-if="timed" class="text-right">{{ r.multiplier != null ? `×${r.multiplier.toFixed(2)}` : '–' }}</td>
          <td v-if="penalties" class="pl-2 text-right">{{ place(r) }}</td>
        </template>
        <td :class="[ui.tdNum, detailed && 'pl-2']">{{ r.score.toLocaleString() }}</td>
      </tr>
    </tbody>
  </table>
  </div>
</template>
