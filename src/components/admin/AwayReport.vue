<script setup>
import { computed } from 'vue'
import { awayReport, awayTime } from '../../lib/awayReport'
import { formatDistance } from '../../lib/geo'
import { ui } from '../../lib/ui'

/** All time away from the game during rounds. `data` is what the admin page has read, and `since` the start of the period. */
const props = defineProps({
  data: { type: Object, required: true },
  since: { type: Number, required: true },
})
const report = computed(() => awayReport(props.data.challenges, props.data.checks, props.since))
const tiles = computed(() => [
  ['Rounds with a clock', report.value.rounds.toLocaleString()],
  ['With time away', report.value.awayRounds.toLocaleString()],
  ['Total time away', report.value.seconds ? awayTime(report.value.seconds) : '–'],
])
const count = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`
const when = (time) => new Date(time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const guess = (r) => (r.km == null ? 'No guess' : `${formatDistance(r.km)} off`)
</script>

<template>
  <div>
    <h2 class="text-[1.2rem] font-bold">Time away from the game</h2>
    <p :class="[ui.muted, ui.small]">
      Every challenge and daily round in which a player left the game, however short the time and however close the guess.
      Only time away while the round's clock was running counts, so rounds without a time limit are left out.
      Leaving means another tab or app, a locked screen, a closed page or Exit. A second device, or another window beside
      the game, can't be seen. Single player games and Your daily aren't recorded. Players don't see this.
    </p>
  </div>
  <p v-if="!data.checks" :class="ui.muted">No rounds recorded, or the records couldn't be read.</p>
  <template v-else>
    <dl class="grid grid-cols-3 gap-4">
      <div v-for="[label, value] in tiles" :key="label">
        <dt class="text-[0.85rem]">{{ label }}</dt>
        <dd class="text-[1.3rem] font-semibold sm:text-[1.6rem]">{{ value }}</dd>
      </div>
    </dl>
    <p v-if="report.unfinished" :class="[ui.muted, ui.small]">
      {{ count(report.unfinished, 'more round') }} started without a guess yet. Time away is saved with the guess, so it isn't known for {{ report.unfinished === 1 ? 'that one' : 'those' }}.
    </p>
    <p v-if="report.noClock" :class="[ui.muted, ui.small]">{{ count(report.noClock, 'round') }} without a time limit left out.</p>
    <div v-if="report.players.length" class="max-h-[32rem] overflow-y-auto">
      <details v-for="p in report.players" :key="p.id" class="border-t border-[#e5e0cf] py-2 text-[0.85rem]">
        <summary class="cursor-pointer">
          <b class="wrap-anywhere">{{ p.name }}</b> · {{ awayTime(p.seconds) }} away
          <span class="text-[#6b7280]">· left {{ count(p.times, 'time') }}, in {{ p.rounds.length.toLocaleString() }} of {{ count(p.played, 'round') }}</span>
        </summary>
        <ul :aria-label="`${p.name}'s time away`" class="mt-1 pl-4">
          <li v-for="r in p.rounds" :key="`${r.code}/${r.round}`" class="border-t border-[#e5e0cf] py-1.5">
            <p>
              <b>{{ awayTime(r.seconds) }} away</b>, left {{ count(r.times, 'time') }}<template v-if="r.took != null"> · round took {{ awayTime(r.took) }}</template>
              · {{ guess(r) }}<template v-if="r.score != null">, {{ count(r.score, 'point') }}</template>
            </p>
            <p :class="[ui.muted, 'wrap-anywhere']">{{ when(r.at) }} · {{ r.challenge || 'Challenge' }} · {{ r.code }} · Round {{ r.round }}</p>
          </li>
        </ul>
      </details>
    </div>
    <p v-else :class="ui.muted">Nobody left the game during a round in this period.</p>
  </template>
</template>
