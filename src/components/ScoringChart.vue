<script setup>
import { computed } from 'vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { LabelLayout } from 'echarts/features'
import { SVGRenderer } from 'echarts/renderers'
import { MAX_ROUND_SCORE } from '../lib/geo'

/**
 * A chart of points for the "How scoring works" window; scoringCharts.js makes the props. ECharts is a big download, so
 * only ScoringRules loads this, once the window is open.
 */
use([LineChart, GridComponent, TooltipComponent, LabelLayout, SVGRenderer])

const props = defineProps({
  lines: { type: Array, required: true }, x: { type: Object, required: true }, mark: { type: Array, required: true }, about: { type: String, required: true },
})

const INK = '#1f2937'
const MUTED = '#6b7280'
const BRAND = '#0f766e'
const OTHER = '#8b919c'

const option = computed(() => {
  const { max, interval, label, title } = props.x
  const many = props.lines.length > 1
  const axis = { axisTick: { show: false }, axisLabel: { color: MUTED, fontSize: 11 } }
  const whole = max % interval === 0
  return {
    animation: false,
    textStyle: { fontFamily: getComputedStyle(document.body).fontFamily },
    grid: { left: 40, right: many ? 56 : 16, top: 10, bottom: 20 },
    xAxis: {
      ...axis, type: 'value', max, interval, splitLine: { show: false }, axisLine: { lineStyle: { color: '#d1d5db' } },
      // The ends stay inside the chart, as the lines' names need the room on the right.
      axisLabel: { ...axis.axisLabel, alignMinLabel: 'left', alignMaxLabel: 'right', showMaxLabel: whole, formatter: label },
    },
    yAxis: { ...axis, type: 'value', max: MAX_ROUND_SCORE, interval: MAX_ROUND_SCORE / 2, splitLine: { lineStyle: { color: '#e5e0cf' } } },
    tooltip: {
      trigger: 'axis', confine: true, transitionDuration: 0, padding: [6, 10], textStyle: { color: INK, fontSize: 12 },
      axisPointer: { lineStyle: { color: MUTED } },
      formatter: (all) => {
        const at = all.filter((p) => p.seriesId !== 'mark')
        return [
          title(at[0].value[0]),
          ...at.map((p) => `${p.marker}${many ? `${p.seriesName}: ` : ''}<b>${p.value[1].toLocaleString()}</b>${many ? '' : ' points'}`),
        ].join('<br>')
      },
    },
    series: [...props.lines.map(({ name, own, data }) => ({
      type: 'line', id: own ? 'own' : name, name, data, showSymbol: false, symbol: 'circle', symbolSize: 8, z: own ? 3 : 2,
      color: own ? BRAND : OTHER, lineStyle: { width: own ? 3 : 1.5 }, emphasis: { disabled: true },
      endLabel: { show: many, formatter: name, color: own ? INK : MUTED, fontWeight: own ? 'bold' : 'normal', fontSize: 11, lineHeight: 14, distance: 5 },
      labelLayout: { moveOverlap: 'shiftY' }, // lines can end close together
    })), {
      type: 'line', id: 'mark', z: 4, color: BRAND, symbol: 'circle', showAllSymbol: true, lineStyle: { width: 1.5, type: 'dashed' }, emphasis: { disabled: true },
      symbolSize: (_, { dataIndex }) => (dataIndex ? 10 : 0), data: [[props.mark[0], 0], props.mark],
    }],
  }
})
</script>

<template>
  <VChart :option="option" :init-options="{ renderer: 'svg' }" autoresize role="img" :aria-label="about" />
</template>
