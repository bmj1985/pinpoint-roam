<script setup>
import { computed, onUnmounted } from 'vue'
import { dayName, THE_DAILY, TRACKS } from '../lib/daily'
import { maxRoundScore } from '../lib/geo'
import { describeSetup, verdict } from '../lib/soloDaily'
import { useSoloDailyStore } from '../stores/soloDaily'
import { ui } from '../lib/ui'

/** One track of your daily against your own past ones: a line on today's, your numbers and the last seven days. */
const props = defineProps({ track: { type: String, required: true } })
const solo = useSoloDailyStore()
onUnmounted(solo.show())
const stats = computed(() => solo.stats[props.track])
const number = (n) => Math.round(n).toLocaleString()
const most = computed(() => stats.value.settings.rounds * maxRoundScore(stats.value.settings))
</script>

<template>
  <div v-if="stats.games" class="grid gap-3 text-center">
    <p :class="[ui.muted, ui.small]"><span aria-hidden="true">{{ TRACKS[track].icon }}</span> Your daily<template v-if="track !== THE_DAILY"> · {{ TRACKS[track].name }}</template></p>
    <p v-if="stats.today" class="font-semibold">{{ verdict(stats) }}</p>
    <dl class="grid grid-cols-4 gap-1">
      <div v-for="[label, value] in [['Played', number(stats.games)], ['Average', stats.same ? number(stats.average) : '–'], ['Best', stats.same ? number(stats.best) : '–'], ['Streak', `🔥 ${stats.streak}`]]" :key="label" class="flex flex-col-reverse">
        <dt :class="[ui.muted, 'text-[0.75rem]']">{{ label }}</dt>
        <dd class="font-bold">{{ value }}</dd>
      </div>
    </dl>
    <p v-if="stats.same < stats.games" :class="[ui.muted, 'text-[0.75rem]']">Average and best are for {{ describeSetup(stats.settings) }}{{ stats.rescored ? ', since its scoring changed' : '' }}.</p>
    <ol aria-label="Last 7 days" class="grid grid-cols-7 gap-1">
      <li v-for="d in stats.week" :key="d.day" class="text-[0.7rem]" :title="dayName(d.day)" :aria-label="`${dayName(d.day)}: ${d.total == null ? 'not played' : number(d.total)}`">
        <span class="flex h-10 items-end rounded bg-[#e5e0cf]/50">
          <span v-if="d.total != null" class="w-full rounded" :class="d.day === solo.today ? 'bg-brand' : 'bg-brand/45'" :style="{ height: `${Math.max(4, (d.total / most) * 100)}%` }"></span>
        </span>
        <span aria-hidden="true" :class="ui.muted">{{ dayName(d.day).slice(0, 1) }}</span>
      </li>
    </ol>
  </div>
</template>
