<script setup>
import { computed } from 'vue'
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
 */
const props = defineProps({ rows: { type: Array, required: true } })
const ch = useChallengeStore()
const past = usePastStore()
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

/** Each "Show more" adds columns of its own below, so the ones already there stay where they are. */
const batches = computed(() => {
  if (!roomy.value) return [props.rows]
  return [...new Set(props.rows.map((c) => c.batch))].map((n) => props.rows.filter((c) => c.batch === n))
})

/** "Luke S. won · you came 2nd of 5", or what there is to say with one player. */
function outcome({ winners, finished, myPlace }) {
  const names = winners.map((w) => (w.id === past.uid ? 'You' : shortName(w.name))).join(' and ')
  if (finished === 1) return `Only ${names === 'You' ? 'you' : names} finished`
  const won = `${names} ${winners.length > 1 ? 'tied' : 'won'}`
  return myPlace > 1 ? `${won} · you came ${ordinal(myPlace)} of ${finished}` : `${won} · ${finished} finished`
}
</script>

<template>
  <ul v-for="(batch, i) in batches" :key="i" :class="roomy && 'columns-[18rem] gap-x-8'">
    <li v-for="c in batch" :key="c.code" class="break-inside-avoid border-b border-[#e5e0cf]" :class="!roomy && 'last:border-b-0'">
      <button class="flex w-full items-center justify-between gap-3 py-2 text-left" :disabled="!!ch.busy" @click="ch.open(c.code)">
        <span class="min-w-0" :class="ui.small">
          <span class="block text-[1rem] font-bold wrap-anywhere">{{ c.name || c.about }}<span v-if="c.creator" class="text-[0.85rem] font-normal text-[#6b7280]"> · {{ c.creator }}</span></span>
          <span class="block">{{ outcome(c) }}</span>
          <!-- A daily's track and day are in its name. -->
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
</template>
