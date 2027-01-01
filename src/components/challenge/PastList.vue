<script setup>
import { computed } from 'vue'
import { longDate, TRACK_IDS, TRACKS } from '../../lib/daily'
import { ordinal } from '../../lib/roundRankings'
import { shortName } from '../../lib/playerNames'
import { ui } from '../../lib/ui'
import { roomy } from '../../lib/wide'
import { useChallengeStore } from '../../stores/challenge'
import { usePastStore } from '../../stores/past'
import RemoveChallenge from './RemoveChallenge.vue'

/**
 * Closed challenges, newest first, each opening its final leaderboard. On
 * computers they go down as many columns as there's room for, with no gaps.
 * A list with dailies in it has a heading for each date. With `across`, a
 * date's dailies are side by side, each game in a column of its own.
 */
const props = defineProps({ rows: { type: Array, required: true }, across: Boolean })
const ch = useChallengeStore()
const past = usePastStore()
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

/** Each "Show more" adds columns of its own below, so the ones already there stay where they are. */
const batches = computed(() => {
  if (!roomy.value) return [props.rows]
  return [...new Set(props.rows.map((c) => c.batch))].map((n) => props.rows.filter((c) => c.batch === n))
})

const dated = computed(() => props.rows.some((c) => c.daily))
/** A batch's rows by date, or all together without dates. */
const byDay = (rows) => (dated.value ? [...new Set(rows.map((c) => c.day))].map((day) => ({ day, rows: rows.filter((c) => c.day === day) })) : [{ rows }])
/** Each game keeps its column on a day when nobody finished one of the others. */
const COLUMN = ['col-start-1', 'col-start-2', 'col-start-3']

/** "Luke S. won · you came 2nd of 5", or what there is to say with one player. */
function outcome({ winners, finished, myPlace }) {
  const names = winners.map((w) => (w.id === past.uid ? 'You' : shortName(w.name))).join(' and ')
  if (finished === 1) return `Only ${names === 'You' ? 'you' : names} finished`
  const won = `${names} ${winners.length > 1 ? 'tied' : 'won'}`
  return myPlace > 1 ? `${won} · you came ${ordinal(myPlace)} of ${finished}` : `${won} · ${finished} finished`
}
</script>

<template>
  <div v-for="(batch, i) in batches" :key="i" :class="roomy && !across && 'columns-[18rem] gap-x-8'">
    <div v-for="g in byDay(batch)" :key="g.day" :class="dated && 'break-inside-avoid pt-4'">
      <h3 v-if="g.day" class="border-b border-[#e5e0cf] pb-1 font-bold text-brand">{{ longDate(g.day) }}</h3>
      <ul :class="across && 'grid grid-cols-3 gap-x-8'">
        <li v-for="c in g.rows" :key="c.code" class="break-inside-avoid border-b border-[#e5e0cf]" :class="[!roomy && 'last:border-b-0', across && COLUMN[TRACK_IDS.indexOf(c.track)]]">
          <button class="flex w-full items-center justify-between gap-3 py-2 text-left" :disabled="!!ch.busy" @click="ch.open(c.code)">
            <span class="min-w-0" :class="ui.small">
              <span class="block text-[1rem] font-bold wrap-anywhere">{{ c.daily && c.track ? TRACKS[c.track].name : c.name || c.about }}<span v-if="c.creator" class="text-[0.85rem] font-normal text-[#6b7280]"> · {{ c.creator }}</span></span>
              <span class="block">{{ outcome(c) }}</span>
              <!-- A daily's day is in the heading above. -->
              <span v-if="!c.daily" :class="[ui.muted, 'block']"><template v-if="c.name">{{ c.about }} · </template>closed {{ date.format(c.closesAt) }}</span>
            </span>
            <span aria-hidden="true" :class="[ui.muted, 'text-[1.3rem]']">›</span>
          </button>
          <RemoveChallenge
            v-if="c.removal"
            :code="c.code" :name="c.name || c.about" :removal="c.removal" :played="c.played"
            :class="[ui.muted, ui.small, '-mt-2 block pb-1']"
            @deleted="past.forget"
          />
        </li>
      </ul>
    </div>
  </div>
</template>
