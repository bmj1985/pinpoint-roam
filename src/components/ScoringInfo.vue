<script setup>
import { computed, ref } from 'vue'
import {
  CONTINENT_SHARE, COUNTRY_BONUS, hasBonuses, MAX_ROUND_SCORE, maxRoundScore, scoreForDistance, scoreGuess,
  SCORING_VERSION,
} from '../lib/geo'
import { formatClock, FREE_LOOK_SECONDS, MOVE, MOVEMENTS, NO_MOVE, NO_MOVE_TIME_LIMIT, speedMultiplier, timeLimitsFor } from '../lib/movement'
import { ui } from '../lib/ui'
import SpeedScore from './SpeedScore.vue'

/**
 * The "i" button in a card's top right corner, and the "How scoring works"
 * window it opens. Every number comes from the scoring code itself. With
 * `choose` (before a game) players can compare both movement modes; otherwise
 * it explains just the rules of the game being played. `family` adds a note on challenges.
 */
const props = defineProps({ settings: { type: Object, required: true }, choose: Boolean, family: Boolean })

const dialog = ref(null)
const movement = ref(MOVE)
function open() {
  movement.value = props.settings.movement ?? MOVE
  dialog.value.showModal()
}

const rules = computed(() => ({
  ...props.settings,
  movement: movement.value,
  ...(props.choose && { scoring: SCORING_VERSION }),
}))
const noMove = computed(() => movement.value === NO_MOVE)
const bonuses = computed(() => hasBonuses(rules.value))
const world = computed(() => rules.value.region === 'world')
const place = computed(() => (rules.value.region === 'usa' ? 'state' : 'country'))
const limit = computed(
  () => (props.settings.movement === NO_MOVE && Number(props.settings.timeLimit)) || NO_MOVE_TIME_LIMIT,
)

const DISTANCES = [0, 100, 500, 1000, 2000, 5000]
const speeds = computed(() => [
  { when: `Free look (first ${FREE_LOOK_SECONDS} seconds)`, at: 0 },
  { when: `${formatClock(limit.value / 2)} left`, at: FREE_LOOK_SECONDS + limit.value / 2 },
  { when: 'At the buzzer', at: FREE_LOOK_SECONDS + limit.value },
])
/** Before a game, every time limit side by side: [seconds into the round, a multiplier per limit]. */
const limits = timeLimitsFor(NO_MOVE)
const speedRows = [0, 30, ...limits.map((l) => l.seconds)].map((used) => {
  const at = FREE_LOOK_SECONDS + used
  return { at, cells: limits.map((l) => (used <= l.seconds ? `× ${speedMultiplier(at, l.seconds).toFixed(2)}` : '–')) }
})
const EXAMPLE_KM = 500
const EXAMPLE_SECONDS = 40
const example = computed(() =>
  scoreGuess(EXAMPLE_KM, { ...rules.value, timeLimit: limit.value }, EXAMPLE_SECONDS, {
    rightContinent: world.value,
    rightCountry: true,
  }),
)
</script>

<template>
  <button type="button" :class="ui.infoBtn" aria-label="How scoring works" title="How scoring works" @click="open">
    i
  </button>
  <!-- The dialog has no padding of its own, so a click on it is a click outside the content. -->
  <dialog ref="dialog" :class="ui.dialog" aria-label="How scoring works" @click.self="dialog.close()">
    <div class="grid gap-4 p-6">
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-[1.4rem] font-bold">How scoring works</h2>
        <button type="button" :class="ui.closeBtn" aria-label="Close" @click="dialog.close()">✕</button>
      </div>

      <div v-if="choose" :class="ui.tabs">
        <button
          v-for="(label, key) in MOVEMENTS"
          :key="key"
          type="button"
          :aria-pressed="movement === key"
          :class="[ui.tab, movement === key && ui.tabOn]"
          @click="movement = key"
        >
          {{ label }}
        </button>
      </div>

      <section>
        <h3 class="font-bold">{{ noMove ? '1. Distance' : 'Distance' }}</h3>
        <p :class="ui.small">
          The closer your pin, the more you score, up to {{ MAX_ROUND_SCORE.toLocaleString() }} points a round.
          <template v-if="!noMove">Nothing else counts, so take your time.</template>
        </p>
        <table class="mt-1 w-full text-[0.9rem]">
          <tbody>
            <tr v-for="km in DISTANCES" :key="km">
              <td :class="ui.td">{{ km ? `${km.toLocaleString()} km away` : 'Spot on (within 25 m)' }}</td>
              <td :class="ui.tdNum">{{ scoreForDistance(km).toLocaleString() }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <template v-if="noMove">
        <section v-if="bonuses">
          <h3 class="font-bold">2. Bonuses</h3>
          <ul class="list-disc pl-5 text-[0.85rem]">
            <li><b>Right {{ place }}:</b> +{{ COUNTRY_BONUS }} points.</li>
            <li v-if="world">
              <b>Right continent:</b> earns back {{ CONTINENT_SHARE * 100 }}% of the points you lost to distance, so it
              helps most when you're far off.
            </li>
            <li v-else-if="choose">World games also have a bonus for the right continent.</li>
          </ul>
        </section>

        <section>
          <h3 class="font-bold">{{ bonuses ? '3' : '2' }}. Speed</h3>
          <p :class="ui.small">
            Your points are multiplied by how fast you guess. The first {{ FREE_LOOK_SECONDS }} seconds are free, then
            <template v-if="choose">it drops evenly to half when time runs out, so a shorter limit drops faster.</template>
            <template v-else>it drops evenly until the {{ formatClock(limit) }} clock runs out.</template>
            The "Max" number during a round shows the most a perfect guess could still earn.
          </p>
          <table v-if="choose" class="mt-1 w-full text-[0.9rem]">
            <thead>
              <tr :class="[ui.muted, ui.small]">
                <th class="text-left font-normal">Guessed at</th>
                <th v-for="l in limits" :key="l.seconds" class="text-right font-normal">{{ l.label }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in speedRows" :key="row.at">
                <td :class="ui.td">{{ formatClock(row.at) }}{{ row.at === FREE_LOOK_SECONDS ? ' or sooner' : '' }}</td>
                <td v-for="(cell, i) in row.cells" :key="i" :class="ui.tdNum">{{ cell }}</td>
              </tr>
            </tbody>
          </table>
          <table v-else class="mt-1 w-full text-[0.9rem]">
            <tbody>
              <tr v-for="s in speeds" :key="s.when">
                <td :class="ui.td">{{ s.when }}</td>
                <td :class="ui.tdNum">× {{ speedMultiplier(s.at, limit).toFixed(2) }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <div :class="[ui.note, ui.small]">
          <b>Example:</b> {{ EXAMPLE_KM }} km away<template v-if="bonuses">, in the right {{ place }}</template>, with a {{ limit / 60 }}-minute limit<br />
          <SpeedScore :round="example" :region="rules.region" />
        </div>
      </template>

      <p v-if="family" :class="ui.small">
        <b>Family challenges:</b> everyone gets the same places, and the leaderboard stays hidden until you finish.
      </p>
      <p :class="[ui.muted, ui.small]">
        If time runs out, a pin you've placed still counts. No pin scores 0.
        The most a round can earn is {{ maxRoundScore(rules).toLocaleString() }}.
      </p>
    </div>
  </dialog>
</template>
