<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { longDate, TRACKS } from '../../lib/daily'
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
 * date's dailies are side by side, with no gap for a game nobody finished.
 */
const props = defineProps({ rows: { type: Array, required: true }, across: Boolean })
const ch = useChallengeStore()
const past = usePastStore()
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

const dated = computed(() => props.rows.some((c) => c.daily))
/** What stays together in a column: a date's dailies under their heading, or a single challenge. */
const blocks = computed(() => {
  if (!dated.value) return props.rows.map((c) => ({ batch: c.batch, rows: [c] }))
  return [...new Set(props.rows.map((c) => c.day))].map((day) => {
    const rows = props.rows.filter((c) => c.day === day)
    return { day, batch: rows[0].batch, rows }
  })
})

/** As many columns as fit, each at least 18rem wide, with 2rem between them. */
const list = ref(null)
const fits = ref(1)
const measure = () => {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  fits.value = Math.max(1, Math.floor((list.value.clientWidth + 2 * rem) / (20 * rem)))
}
const watcher = new ResizeObserver(measure)
onMounted(() => {
  measure()
  watcher.observe(list.value)
})
onBeforeUnmount(() => watcher.disconnect())

/**
 * The blocks in columns, newest first down each. Each "Show more" goes on at the bottom of every column, so the ones
 * already there stay where they are and no gap opens between the two.
 */
const columns = computed(() => {
  const n = roomy.value && !props.across ? fits.value : 1
  const all = Array.from({ length: n }, () => [])
  let total = 0
  for (const batch of new Set(blocks.value.map((b) => b.batch))) {
    const added = blocks.value.filter((b) => b.batch === batch)
    total += added.length
    // Columns differ by one at most, the left ones longer.
    all.forEach((column, i) => column.push(...added.splice(0, Math.floor(total / n) + (i < total % n ? 1 : 0) - column.length)))
  }
  // Without dates, a column is a single list.
  return dated.value ? all : all.map((column) => [{ rows: column.flatMap((b) => b.rows) }])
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
  <div ref="list" class="grid gap-x-8" :style="{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }">
    <div v-for="(column, i) in columns" :key="i">
      <div v-for="g in column" :key="g.day" :class="dated && 'pt-4'">
        <!-- Smaller than the list's own green title, and on a band of its own so it still stands out. -->
        <h3 v-if="g.day" class="rounded bg-[#e5e0cf]/60 px-2 py-1 text-[0.85rem] font-bold text-ink">{{ longDate(g.day) }}</h3>
        <ul :class="across && 'grid grid-cols-3 gap-x-8'">
          <li v-for="c in g.rows" :key="c.code" class="border-b border-[#e5e0cf]" :class="!roomy && 'last:border-b-0'">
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
  </div>
</template>
