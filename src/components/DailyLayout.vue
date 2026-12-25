<script setup>
import { computed } from 'vue'
import { speedCounts } from '../lib/movement'
import { roundsAndTime } from '../lib/openChallenges'
import { THE_DAILY } from '../lib/daily'
import TrackRow from './TrackRow.vue'
import { ui } from '../lib/ui'

/**
 * The day's games, on both tabs: the daily itself in a box of its own with the big button, which is the one to play,
 * and the featured games under it. `games` are by track, each { id, settings, action, done, streak }: days in a row it's been finished.
 */
const props = defineProps({
  /** The daily's name, and the name of the whole group for screen readers. */
  title: { type: String, required: true },
  label: { type: String, required: true },
  games: { type: Array, required: true },
  disabled: Boolean,
  outlined: Boolean,
})
defineEmits(['go'])
const main = computed(() => props.games.find((g) => g.id === THE_DAILY))
const featured = computed(() => props.games.filter((g) => g.id !== THE_DAILY))
</script>

<template>
  <div role="group" :aria-label="label" class="grid min-w-0 gap-[0.9rem] lg:flex lg:flex-col low:gap-2">
    <fieldset :class="[ui.box, ui.dailyBox, 'text-center lg:grow lg:content-center low:gap-1.5 low:pb-2.5', outlined && 'outline-4 outline-offset-2 outline-brand']">
      <legend :class="[ui.legend, ui.dailyLegend]">{{ title }}</legend>
      <div :class="ui.small">
        <p class="text-[1.05rem] font-semibold">{{ roundsAndTime(main.settings) }}<template v-if="speedCounts(main.settings)"> · speed counts</template></p>
        <slot name="daily" :game="main" />
      </div>
      <p v-if="main.streak" class="font-semibold">🔥 {{ main.streak }} {{ main.streak === 1 ? 'day' : 'days' }} in a row</p>
      <div :class="[ui.row, 'mt-0 flex-wrap']">
        <button
          v-if="main.action"
          type="button"
          :class="[main.done ? ui.btn : [ui.btnPrimary, 'px-10 text-xl']]"
          :disabled="disabled"
          :aria-label="`${main.action}: ${title}`"
          @click="$emit('go', main.id)"
        >{{ main.action }}</button>
        <slot name="more" :game="main" />
      </div>
      <slot name="champ" :game="main" />
    </fieldset>
    <fieldset :class="[ui.box, 'gap-0 py-0']">
      <legend :class="ui.legend">Featured games</legend>
      <ul class="grid">
        <TrackRow
          v-for="g in featured"
          :key="g.id"
          :track="g.id"
          :settings="g.settings"
          :action="g.action"
          :done="g.done"
          :streak="g.streak"
          :disabled="disabled"
          @go="$emit('go', g.id)"
        >
          <slot name="featured" :game="g" />
        </TrackRow>
      </ul>
    </fieldset>
  </div>
</template>
