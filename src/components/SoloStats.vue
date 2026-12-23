<script setup>
import { computed, onUnmounted } from 'vue'
import { DAILY_SETTINGS, dailyName } from '../lib/daily'
import { maxRoundScore } from '../lib/geo'
import { describeSetup, verdict } from '../lib/soloDaily'
import { useSoloDailyStore } from '../stores/soloDaily'
import { ui } from '../lib/ui'

/** Your daily against your own past ones: a line on today's, your numbers and the last seven days. */
const solo = useSoloDailyStore()
onUnmounted(solo.show())
const stats = computed(() => solo.stats)
const number = (n) => Math.round(n).toLocaleString()
const MOST = DAILY_SETTINGS.rounds * maxRoundScore(DAILY_SETTINGS)
const weekday = (day) => dailyName(day).replace('Daily · ', '')
</script>

<template>
  <div v-if="stats.games" class="grid gap-3 text-center">
    <p v-if="stats.today" class="font-semibold">{{ verdict(stats) }}</p>
    <dl class="grid grid-cols-4 gap-1">
      <div v-for="[label, value] in [['Played', number(stats.games)], ['Average', stats.same ? number(stats.average) : '–'], ['Best', stats.same ? number(stats.best) : '–'], ['Streak', `🔥 ${stats.streak}`]]" :key="label" class="flex flex-col-reverse">
        <dt :class="[ui.muted, 'text-[0.75rem]']">{{ label }}</dt>
        <dd class="font-bold">{{ value }}</dd>
      </div>
    </dl>
    <p v-if="stats.same < stats.games" :class="[ui.muted, 'text-[0.75rem]']">Average and best are for {{ describeSetup(stats.settings) }}{{ stats.rescored ? ', since its scoring changed' : '' }}.</p>
    <ol aria-label="Last 7 days" class="grid grid-cols-7 gap-1">
      <li v-for="d in stats.week" :key="d.day" class="text-[0.7rem]" :title="weekday(d.day)" :aria-label="`${weekday(d.day)}: ${d.total == null ? 'not played' : number(d.total)}`">
        <span class="flex h-10 items-end rounded bg-[#e5e0cf]/50">
          <span v-if="d.total != null" class="w-full rounded" :class="d.day === solo.today ? 'bg-brand' : 'bg-brand/45'" :style="{ height: `${Math.max(4, (d.total / MOST) * 100)}%` }"></span>
        </span>
        <span aria-hidden="true" :class="ui.muted">{{ weekday(d.day).slice(0, 1) }}</span>
      </li>
    </ol>
  </div>
</template>
