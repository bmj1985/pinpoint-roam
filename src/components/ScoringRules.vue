<script setup>
import { computed, defineAsyncComponent, h } from 'vue'
import {
  CONTINENT_PENALTY, CONTINENT_SHARE, COUNTRY_BONUS, COUNTRY_PENALTY, DISTANCE_SCALE_KM, distanceScale, hasBonuses, hasLatitudeBonus,
  hasPenalties, hasSum, KM_PER_MILE, LATITUDE, latitudePoints, LONGEST_SECONDS, MAX_ROUND_SCORE,
  maxRoundScore, newScoring, scalesWithTime, scoreForDistance, scoreGuess, spotOnDistance, USUAL_SECONDS,
} from '../lib/geo'
import { formatClock, FREE_LOOK_SECONDS, NO_MOVE_TIME_LIMIT, speedLoss, speedCounts, speedMultiplier, GUIDE_LIMITS } from '../lib/movement'
import { units } from '../lib/settings'
import { ui } from '../lib/ui'
import SpeedScore from './SpeedScore.vue'

/**
 * The scoring rules, for the "How scoring works" window. Every number comes
 * from the scoring code itself. `choose` means no game has started yet, so it
 * explains the Scoring choice given by `speed`; otherwise it explains the game
 * being played, which can be a challenge with older rules. `family` is for challenges and adds a note on them, and `wide` puts the
 * points beside the formula and notes on computers. The chart is only fetched once `opened`.
 */
const props = defineProps({ settings: { type: Object, required: true }, speed: Boolean, choose: Boolean, family: Boolean, wide: Boolean, opened: Boolean })

const ScoringChart = defineAsyncComponent({
  loader: () => import('./ScoringChart.vue'),
  errorComponent: () => h('p', { class: [ui.muted, ui.small, 'grid place-items-center'] }, "The chart couldn't be loaded, but the points below are the same."),
})

const rules = computed(() => {
  const timeLimit = Number(props.settings.timeLimit)
  if (!props.choose) return { ...props.settings, timeLimit }
  // Speed needs a limit, so without one the example uses the usual 2 minutes.
  const { speed } = props
  return { ...props.settings, scoring: newScoring(props.family ? 'challenge' : 'single', props.settings.region), speed, timeLimit: timeLimit || (speed ? NO_MOVE_TIME_LIMIT : 0) }
})
const bonuses = computed(() => hasBonuses(rules.value))
const penalties = computed(() => hasPenalties(rules.value))
const latitude = computed(() => hasLatitudeBonus(rules.value))
/** Whether the time limit sets how much a miss is forgiven. */
const timed = computed(() => scalesWithTime(rules.value))
const fast = computed(() => speedCounts(rules.value))
const world = computed(() => rules.value.region === 'world')
const place = computed(() => (rules.value.region === 'usa' ? 'state' : 'country'))
const limit = computed(() => rules.value.timeLimit)

/** In the player's units, like every distance they see; the scoring code takes kilometres. */
const unit = computed(() => (units.value === 'km'
  ? { name: 'km', km: 1, far: 5000, distances: [0, 100, 1000, 2000], example: 500, degree: 111 }
  : { name: 'miles', km: KM_PER_MILE, far: 3000, distances: [0, 50, 500, 1000], example: 300, degree: 69 }))
const speeds = computed(() => [
  { when: `Free look (first ${FREE_LOOK_SECONDS} seconds)`, at: 0 },
  { when: `${formatClock(limit.value / 2)} left`, at: FREE_LOOK_SECONDS + limit.value / 2 },
  { when: 'At the buzzer', at: FREE_LOOK_SECONDS + limit.value },
])
/** Before a game, every time limit side by side: [seconds into the round, a multiplier per limit]. */
const limits = GUIDE_LIMITS.map((seconds) => ({ seconds }))
const speedRows = computed(() => [30, ...limits.map((l) => l.seconds)].map((used) => {
  const at = FREE_LOOK_SECONDS + used
  return { at, cells: limits.map((l) => (used <= l.seconds ? speedMultiplier(at, l.seconds, rules.value.scoring).toFixed(2) : '–')) }
}))
/** The whole sum as scoreGuess works it out, e.g. "max(0, round(Distance × Speed) − Penalties)". */
const formula = computed(() => {
  const points = bonuses.value ? '(Distance + Bonuses)' : 'Distance'
  const sped = fast.value ? `round(${points} × Speed)` : points
  const kept = penalties.value ? `max(0, ${sped} − Penalties)` : sped
  return latitude.value ? `${kept} + Latitude` : kept
})
/** What 1,000 miles (or km) further away leaves of the distance points, as a percentage. */
const kept = computed(() => Math.round(Math.exp((-1000 * unit.value.km) / distanceScale(rules.value)) * 100))
const inUnits = (km) => Math.round(km / unit.value.km).toLocaleString()
const lasting = computed(() => (limit.value ? `${limit.value / 60}-minute rounds` : 'rounds with no limit'))
const EXAMPLE_SECONDS = 40
const EXAMPLE_LATITUDE = 2
const example = computed(() =>
  scoreGuess(unit.value.example * unit.value.km, rules.value, EXAMPLE_SECONDS, { rightContinent: world.value, rightCountry: !penalties.value, latitudeOff: EXAMPLE_LATITUDE }),
)
</script>

<template>
  <div :class="['grid content-start gap-4', wide && 'lg:grid-cols-2 lg:gap-x-8 lg:[&_td]:py-px']">
    <div :class="['grid min-w-0 content-start gap-4', wide && 'lg:gap-2.5']">
      <section>
        <h3 class="font-bold">1. Distance</h3>
        <p :class="ui.small">
          The closer your pin, the more you score, up to {{ MAX_ROUND_SCORE.toLocaleString() }} points a round.
          <template v-if="timed">Shorter rounds forgive a miss more, and longer ones less. These are the points for {{ lasting }}.</template>
        </p>
        <div :class="['mt-1 h-40', wide && (fast ? 'lg:h-28' : 'lg:h-56')]"><ScoringChart v-if="opened" class="size-full" :settings="rules" :unit="unit" /></div>
        <table class="mt-1 w-full text-[0.9rem]">
          <tbody>
            <tr v-for="far in unit.distances" :key="far">
              <td :class="ui.td">{{ far ? `${far.toLocaleString()} ${unit.name} away` : `Spot on (within about ${spotOnDistance()})` }}</td>
              <td :class="ui.tdNum">{{ scoreForDistance(far * unit.km, rules).toLocaleString() }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="bonuses">
        <h3 class="font-bold">2. Bonuses</h3>
        <ul class="list-disc pl-5 text-[0.85rem]">
          <li><b>Right {{ place }}:</b> +{{ COUNTRY_BONUS }} points.</li>
          <li v-if="world">
            <b>Right continent:</b> earns back {{ CONTINENT_SHARE * 100 }}% of the points you lost to distance, so it
            helps most when you're far off.
          </li>
        </ul>
      </section>

      <section v-if="fast">
        <h3 class="font-bold">{{ bonuses ? '3' : '2' }}. Speed</h3>
        <p :class="ui.small">
          Your points are multiplied by how fast you guess. The first {{ FREE_LOOK_SECONDS }} seconds are free, then
          <template v-if="choose">it drops evenly to {{ Math.round((1 - speedLoss(rules.scoring)) * 100) }}% when time runs out, so a shorter limit drops faster.</template>
          <template v-else>it drops evenly until the {{ formatClock(limit) }} clock runs out.</template>
          The "Max" number during a round shows the most a perfect guess could still earn.
        </p>
        <table v-if="choose" class="mt-1 w-full text-[0.9rem]">
          <thead>
            <tr :class="[ui.muted, ui.small]">
              <th class="text-left font-normal">Guessed at</th>
              <th v-for="l in limits" :key="l.seconds" class="text-right font-normal">{{ l.seconds / 60 }} min</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in speedRows" :key="row.at">
              <td :class="ui.td">{{ formatClock(row.at) }}</td>
              <td v-for="(cell, i) in row.cells" :key="i" :class="ui.tdNum">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
        <table v-else class="mt-1 w-full text-[0.9rem]">
          <tbody>
            <tr v-for="s in speeds" :key="s.when">
              <td :class="ui.td">{{ s.when }}</td>
              <td :class="ui.tdNum">× {{ speedMultiplier(s.at, limit, rules.scoring).toFixed(2) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="penalties">
        <h3 class="font-bold">{{ fast ? '3' : '2' }}. Penalties</h3>
        <p :class="ui.small">{{ fast ? 'Taken off after speed.' : 'Taken off your distance points.' }} A round never drops below 0.</p>
        <table class="mt-1 w-full text-[0.9rem]">
          <tbody>
            <tr>
              <td :class="ui.td">Wrong {{ place }}</td>
              <td :class="ui.tdNum">−{{ COUNTRY_PENALTY }}</td>
            </tr>
            <tr v-if="world || choose">
              <td :class="ui.td">Wrong continent{{ world ? '' : ' (World games only)' }}</td>
              <td :class="ui.tdNum">−{{ CONTINENT_PENALTY }}</td>
            </tr>
          </tbody>
        </table>
        <p :class="[ui.small, 'mt-1']">
          <template v-if="world">
            They add up, so the wrong continent usually costs {{ COUNTRY_PENALTY + CONTINENT_PENALTY }}.
          </template>
          A pin in the sea counts as the wrong {{ place }}<template v-if="world">, but still as the right continent if it's near its coast</template>.
        </p>
      </section>

      <section v-if="latitude">
        <h3 class="font-bold">{{ fast ? '4' : '3' }}. Latitude bonus</h3>
        <p v-if="choose" :class="ui.small">In No move World games only.</p>
        <p :class="ui.small">If you're in the wrong country or continent, a pin near the right latitude earns back points, up to what the penalties took.</p>
        <table class="mt-1 w-full text-[0.9rem]">
          <tbody>
            <tr v-for="off in [0, 1, 3, 5, LATITUDE.range]" :key="off">
              <td :class="ui.td">{{ off ? `${off}° too far north or south` : 'Exactly right' }}</td>
              <td :class="ui.tdNum">+{{ latitudePoints(off) }}</td>
            </tr>
          </tbody>
        </table>
        <p :class="[ui.small, 'mt-1']">
          So it's at most {{ COUNTRY_PENALTY }} for the wrong country, or {{ COUNTRY_PENALTY + CONTINENT_PENALTY }} if the continent is wrong too. It slides evenly
          in between, and there's nothing past {{ LATITUDE.range }}°. One degree is about {{ unit.degree }} {{ unit.name }}. It doesn't matter how far
          off you are east or west. It's added last, so it counts even when penalties took everything.
        </p>
      </section>

      </div>
    <div :class="['grid min-w-0 content-start gap-4', wide && 'lg:gap-2.5']">
      <section>
        <h3 class="font-bold">{{ 2 + [bonuses, fast, penalties, latitude].filter(Boolean).length }}. The formula</h3>
        <dl class="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 font-mono text-[0.75rem]">
          <dt class="font-bold">Score</dt>
          <dd>= {{ formula }}</dd>
          <dt class="font-bold">Distance</dt>
          <dd>= round({{ MAX_ROUND_SCORE.toLocaleString() }} × e<sup>−{{ unit.name }} ÷ {{ timed ? 'Scale' : inUnits(DISTANCE_SCALE_KM) }}</sup>)</dd>
          <template v-if="timed">
            <dt class="font-bold">Scale</dt>
            <dd>= {{ inUnits(DISTANCE_SCALE_KM) }} × √({{ USUAL_SECONDS / 60 }} ÷ minutes)</dd>
          </template>
          <template v-if="fast">
            <dt class="font-bold">Speed</dt>
            <dd>= 1 − {{ speedLoss(rules.scoring) }} × seconds ÷ {{ choose ? 'time limit' : limit }}</dd>
          </template>
          <template v-if="penalties">
            <dt class="font-bold">Penalties</dt>
            <dd>= {{ COUNTRY_PENALTY }} if wrong {{ place }}<template v-if="world"> + {{ CONTINENT_PENALTY }} if wrong continent</template></dd>
          </template>
          <template v-if="latitude">
            <dt class="font-bold">Latitude</dt>
            <dd>= min(Penalties, {{ LATITUDE.most }} − {{ LATITUDE.perDegree }} × degrees off)</dd>
          </template>
        </dl>
        <p :class="[ui.small, 'mt-1']">
          <template v-if="timed">Scale is {{ inUnits(distanceScale(rules)) }} for {{ lasting }}. Anything over {{ LONGEST_SECONDS / 60 }} minutes, or no limit, counts as {{ LONGEST_SECONDS / 60 }}.{{ ' ' }}</template>
          <i>e</i> is about 2.718, so every extra 1,000 {{ unit.name }} leaves about {{ kept }}% of the distance points.
          <template v-if="fast">
            Seconds are whole seconds after the {{ FREE_LOOK_SECONDS }}-second free look, so Speed is 1 until it
            ends{{ choose ? '. The time limit is in seconds too' : '' }}. Speed is rounded to two decimals.
          </template>
          <template v-if="penalties">max(0, …) means {{ latitude ? "penalties can't take points" : "a round can't go" }} below 0.</template>
          <template v-if="latitude">{{ ' ' }}min(Penalties, …) means the bonus can't be more than the penalties.
            Latitude is 0 past {{ LATITUDE.range }}°{{ choose ? ', or in any game but No move World' : '' }}. Degrees
            are rounded to one decimal.</template>
        </p>
      </section>

      <div :class="[ui.note, ui.small]">
        <b>Example:</b> {{ unit.example }} {{ unit.name }} away<template v-if="bonuses">, in the right {{ place }}</template><template v-if="penalties">, in the wrong {{ place }}<template v-if="world"> but on the right continent</template></template><template v-if="example.latitudeBonus">, {{ EXAMPLE_LATITUDE }}° too far north</template><template v-if="fast">, with a {{ limit / 60 }}-minute limit</template><br />
        <SpeedScore v-if="hasSum(example)" :round="example" :region="rules.region" />
        <template v-else>{{ example.score.toLocaleString() }} points, however long you took</template>
      </div>

      <p v-if="choose" :class="ui.small">
        <template v-if="fast">Needs a time limit.</template>
        <template v-else-if="timed">How fast you guess doesn't affect your points, but the time limit does.</template>
        <template v-else>Time doesn't affect your points. A time limit only decides when the round ends.</template>
        The rules are the same for Move around and No move.
      </p>
      <p v-if="family" :class="ui.small">
        <b>Challenges:</b> everyone gets the same places, and the leaderboard stays hidden until you finish.
        A tie goes to whoever was closer in all (a round with no guess counts as the far side of the world),
        and in a round to whoever was closer in it.
      </p>
      <p :class="[ui.muted, ui.small]">
        If time runs out, a pin you've placed still counts. No pin scores 0.
        The most a round can earn is {{ maxRoundScore(rules).toLocaleString() }}.
      </p>
      <!-- The licence of the border data (public/geo/borders) asks for this credit. -->
      <p :class="[ui.muted, ui.small]">
        Borders: <a class="underline" href="https://www.geoboundaries.org/" target="_blank" rel="noopener">geoBoundaries</a>
        (<a class="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), simplified.
      </p>
    </div>
  </div>
</template>
