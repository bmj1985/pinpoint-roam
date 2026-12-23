<script setup>
import { computed } from 'vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { LabelLayout } from 'echarts/features'
import { SVGRenderer } from 'echarts/renderers'
import { countedSeconds, LONGEST_SECONDS, MAX_ROUND_SCORE, scalesWithTime, scoreForDistance } from '../lib/geo'

/**
 * Points by distance, for the "How scoring works" window. If the time limit counts, the game's own is
 * in teal, next to others to compare it with. ECharts is a big download, so
 * only ScoringRules loads this, once the window is open.
 */
use([LineChart, GridComponent, TooltipComponent, LabelLayout, SVGRenderer])

/** `unit` is the player's: its name, how many kilometres it is, and how far the chart goes. */
const props = defineProps({ settings: { type: Object, required: true }, unit: { type: Object, required: true } })

const COMPARED = [60, 300, 1800]
const STEPS = 60
const INK = '#1f2937'
const MUTED = '#6b7280'
const BRAND = '#0f766e'
const OTHER = '#8b919c'

const minutes = (seconds) => `${Math.round(seconds / 60)} min`
const lines = computed(() => {
  const own = { timeLimit: props.settings.timeLimit, name: 'Points', own: true }
  if (!scalesWithTime(props.settings)) return [own]
  const counted = countedSeconds(props.settings)
  own.name = props.settings.timeLimit ? minutes(props.settings.timeLimit) : 'No limit'
  // Leaves out any so close to the game's own that the lines would run together.
  const others = COMPARED.filter((s) => Math.max(s / counted, counted / s) >= 2 && (counted < LONGEST_SECONDS || s < 1800))
  return [...others.map((timeLimit) => ({ timeLimit, name: minutes(timeLimit) })), own].sort((a, b) => countedSeconds(a) - countedSeconds(b))
})
const about = computed(() => {
  const middle = 1000
  const points = ({ name, timeLimit }) =>
    `${lines.value.length > 1 ? `${name}: ` : ''}${scoreForDistance(middle * props.unit.km, { ...props.settings, timeLimit }).toLocaleString()} points`
  return `Chart of points by distance, falling from ${MAX_ROUND_SCORE.toLocaleString()} on the spot. ${middle.toLocaleString()} ${props.unit.name} away, ${lines.value.map(points).join(', ')}.`
})

const option = computed(() => {
  const { km, name: unitName, far } = props.unit
  const many = lines.value.length > 1
  const axis = { axisTick: { show: false }, axisLabel: { color: MUTED, fontSize: 11 } }
  return {
    animation: false,
    textStyle: { fontFamily: getComputedStyle(document.body).fontFamily },
    grid: { left: 40, right: many ? 56 : 16, top: 10, bottom: 20 },
    xAxis: {
      ...axis, type: 'value', max: far, interval: 1000, splitLine: { show: false }, axisLine: { lineStyle: { color: '#d1d5db' } },
      // The unit goes on the 0, as the lines' names need the room at the other end.
      axisLabel: { ...axis.axisLabel, alignMinLabel: 'left', alignMaxLabel: 'right', formatter: (away) => (away ? away.toLocaleString() : `0 ${unitName}`) },
    },
    yAxis: { ...axis, type: 'value', max: MAX_ROUND_SCORE, interval: MAX_ROUND_SCORE / 2, splitLine: { lineStyle: { color: '#e5e0cf' } } },
    tooltip: {
      trigger: 'axis', confine: true, transitionDuration: 0, padding: [6, 10], textStyle: { color: INK, fontSize: 12 },
      axisPointer: { lineStyle: { color: MUTED } },
      formatter: (at) => [
        `${at[0].value[0].toLocaleString()} ${unitName} away`,
        ...at.map((p) => `${p.marker}${many ? `${p.seriesName}: ` : ''}<b>${p.value[1].toLocaleString()}</b>${many ? '' : ' points'}`),
      ].join('<br>'),
    },
    series: lines.value.map(({ name, timeLimit, own }) => ({
      type: 'line', name, showSymbol: false, symbol: 'circle', symbolSize: 8, z: own ? 3 : 2,
      color: own ? BRAND : OTHER, lineStyle: { width: own ? 3 : 1.5 }, emphasis: { disabled: true },
      data: Array.from({ length: STEPS + 1 }, (_, i) => [(far * i) / STEPS, scoreForDistance(((far * i) / STEPS) * km, { ...props.settings, timeLimit })]),
      endLabel: { show: many, formatter: name, color: own ? INK : MUTED, fontWeight: own ? 'bold' : 'normal', fontSize: 11, lineHeight: 14, distance: 5 },
      labelLayout: { moveOverlap: 'shiftY' }, // short limits end higher up, and long ones close together
    })),
  }
})
</script>

<template>
  <VChart :option="option" :init-options="{ renderer: 'svg' }" autoresize role="img" :aria-label="about" />
</template>
