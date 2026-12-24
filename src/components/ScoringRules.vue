<script setup>
import { computed, defineAsyncComponent, h } from 'vue'
import {
  bendsWithTime, CONTINENT_PENALTY, CONTINENT_SHARE, COUNTRY_BONUS, COUNTRY_PENALTY, DISTANCE_SCALE_KM, distancePower, distanceScale, hasBonuses, hasLatitudeBonus,
  hasPenalties, hasSum, LATITUDE, latitudePoints, LONGEST_SECONDS, LOWEST_POWER, MAX_ROUND_SCORE,
  maxRoundScore, newScoring, scalesWithTime, scoreForDistance, scoreGuess, SHORTEST_SECONDS, spotOnDistance, USUAL_SECONDS,
} from '../lib/geo'
import { describeLimit, formatClock, FREE_LOOK_SECONDS, NO_MOVE_TIME_LIMIT, shortLimit, speedCounts, speedCurve, speedLoss } from '../lib/movement'
import { distanceChart, speedChart, UNITS } from '../lib/scoringCharts'
import { units } from '../lib/settings'
import { ui } from '../lib/ui'
import RangeField from './RangeField.vue'
import SpeedScore from './SpeedScore.vue'

/**
 * The scoring rules, for the "How scoring works" window. Every number comes
 * from the scoring code itself. `choose` means no game has started yet, so it
 * explains the Scoring choice given by `speed`; otherwise it explains the game
 * being played, which can be a challenge with older rules. `family` is for challenges and adds a note on them, and `wide` puts the
 * points beside the formula and notes on computers. The charts are only fetched once `opened`.
 */
const props = defineProps({ settings: { type: Object, required: true }, speed: Boolean, choose: Boolean, family: Boolean, wide: Boolean, opened: Boolean })
const EXAMPLE_SECONDS = 40
/** For trying things out, which changes nothing in the game: a time limit in seconds, a distance in the player's units, and when you guess. Null until they're moved. */
const tried = defineModel('tried', { type: Number, default: null })
const away = defineModel('away', { type: Number, default: null })
const guessed = defineModel('guessed', { type: Number, default: null })

const ScoringChart = defineAsyncComponent({
  loader: () => import('./ScoringChart.vue'),
  errorComponent: () => h('p', { class: [ui.muted, ui.small, 'grid place-items-center'] }, "The chart couldn't be loaded, but the sliders below still work."),
})

const own = computed(() => {
  const timeLimit = Number(props.settings.timeLimit)
  if (!props.choose) return { ...props.settings, timeLimit }
  // Speed needs a limit, so without one the example uses the usual 2 minutes.
  const { speed } = props
  const settings = { ...props.settings, speed, timeLimit: timeLimit || (speed ? NO_MOVE_TIME_LIMIT : 0) }
  // The version for long rounds scores short ones the same as theirs, so the sliders and charts can go from one to the other.
  return { ...settings, scoring: newScoring({ ...settings, timeLimit: LONGEST_SECONDS }) }
})
/** The same, with the time limit being tried. Only a speed game can't go without one. */
const rules = computed(() => (tried.value !== null && (speedCounts(own.value) ? tried.value : scalesWithTime(own.value))
  ? { ...own.value, timeLimit: tried.value } : own.value))
const bonuses = computed(() => hasBonuses(rules.value))
const penalties = computed(() => hasPenalties(rules.value))
const latitude = computed(() => hasLatitudeBonus(rules.value))
/** Whether the time limit sets how much a miss is forgiven. */
const timed = computed(() => scalesWithTime(rules.value))
/** Whether close misses cost more in long rounds, and how much (1 is no more). */
const bends = computed(() => bendsWithTime(rules.value))
const power = computed(() => distancePower(rules.value))
const fast = computed(() => speedCounts(rules.value))
/** How much more speed takes off early in the round, or 0 if it's the same all through. */
const curve = computed(() => speedCurve(rules.value.scoring))
/** The percentage of the points left at the buzzer. */
const left = computed(() => Math.round((1 - speedLoss(rules.value.scoring)) * 100))
const world = computed(() => rules.value.region === 'world')
const place = computed(() => (rules.value.region === 'usa' ? 'state' : 'country'))
const limit = computed(() => rules.value.timeLimit)

/** In the player's units, like every distance they see; the scoring code takes kilometres. */
const unit = computed(() => UNITS[units.value])
/** The time limits to try: these, no limit (0) unless speed counts, and the game's own. */
const STOPS = [10, 20, 30, ...[1, 2, 3, 4, 5, 7, 10, 15, 20, 30, 45, 60].map((m) => m * 60)]
const stops = computed(() => {
  const all = [...new Set([...STOPS, own.value.timeLimit])].filter(Boolean).sort((a, b) => a - b)
  return fast.value ? all : [...all, 0]
})
const timeName = computed(() => (limit.value ? shortLimit(limit.value) : 'No limit'))
const miss = computed({ get: () => away.value ?? unit.value.example, set: (to) => (away.value = to) })
const missName = computed(() => `${miss.value.toLocaleString()} ${unit.value.name}`)
const stop = computed({ get: () => stops.value.indexOf(limit.value), set: (i) => (tried.value = stops.value[i]) })
/** When you guess, which can't be after time runs out. */
const last = computed(() => FREE_LOOK_SECONDS + limit.value)
const seconds = computed({ get: () => Math.min(guessed.value ?? EXAMPLE_SECONDS, last.value), set: (at) => (guessed.value = at) })
/** The whole sum as scoreGuess works it out, e.g. "max(0, round(Distance × Speed) − Penalties)". */
const formula = computed(() => {
  const points = bonuses.value ? '(Distance + Bonuses)' : 'Distance'
  const sped = fast.value ? `round(${points} × Speed)` : points
  const kept = penalties.value ? `max(0, ${sped} − Penalties)` : sped
  return latitude.value ? `${kept} + Latitude` : kept
})
/** What the first 1,000 miles (or km) off leave of the distance points, as a percentage. Without a bend, every other 1,000 leaves as much. */
const kept = computed(() => Math.round(Math.exp(-(((1000 * unit.value.km) / distanceScale(rules.value)) ** power.value)) * 100))
const inUnits = (km) => Math.round(km / unit.value.km).toLocaleString()
/** The time limit in front of a noun, e.g. "10-second". */
const limitWord = computed(() => describeLimit(limit.value).replace(/ (\w+?)s?$/, '-$1'))
const lasting = computed(() => (limit.value ? `${limitWord.value} rounds` : 'rounds with no limit'))
const EXAMPLE_LATITUDE = 2
const SLIDERS = 'mt-1 grid grid-cols-[auto_minmax(0,1fr)_5.5rem] items-center gap-x-3 gap-y-1 text-[0.9rem]'
const example = computed(() =>
  scoreGuess(miss.value * unit.value.km, rules.value, seconds.value, { rightContinent: world.value, rightCountry: !penalties.value, latitudeOff: EXAMPLE_LATITUDE }),
)
</script>

<template>
  <div :class="['grid content-start gap-4', wide && 'lg:grid-cols-2 lg:gap-x-8 lg:[&_td]:py-px']">
    <div :class="['grid min-w-0 content-start gap-4', wide && 'lg:gap-2.5']">
      <section>
        <h3 class="font-bold">1. Distance</h3>
        <p :class="ui.small">
          The closer your pin, the more you score, up to {{ MAX_ROUND_SCORE.toLocaleString() }} points a round for a pin within about {{ spotOnDistance(rules) }}.
          <template v-if="timed">Shorter rounds forgive a miss more, and longer ones less{{ bends ? ', close misses most of all' : '' }}.</template>
        </p>
        <div :class="['mt-1 h-40', wide && (fast ? 'lg:h-28' : 'lg:h-56')]"><ScoringChart v-if="opened" class="size-full" v-bind="distanceChart(rules, unit, miss)" /></div>
        <div :class="SLIDERS">
          <RangeField v-if="timed" v-model="stop" label="Round time" :text="timeName" :max="stops.length - 1" />
          <RangeField v-model="miss" label="Distance off" :text="missName" :max="unit.far" :step="10" />
          <template v-if="!fast">
            <span class="col-span-2">Points</span>
            <output class="text-right font-bold">{{ scoreForDistance(miss * unit.km, rules).toLocaleString() }}</output>
          </template>
        </div>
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
          The first {{ FREE_LOOK_SECONDS }} seconds are free, then your points drop {{ curve ? 'fast at first and then more slowly,' : 'evenly' }} to {{ left }}% when time runs out.
          The "Max" number during a round is what a perfect guess could still earn.
        </p>
        <div :class="['mt-1 h-40', wide && 'lg:h-28']"><ScoringChart v-if="opened" class="size-full" v-bind="speedChart(rules, unit, miss, seconds)" /></div>
        <div :class="SLIDERS">
          <RangeField v-if="!timed" v-model="stop" label="Round time" :text="timeName" :max="stops.length - 1" />
          <RangeField v-model="seconds" label="Guessed at" :text="formatClock(seconds)" :max="last" />
          <span class="col-span-2">Points</span>
          <output class="text-right font-bold">{{ speedChart(rules, unit, miss, seconds).mark[1].toLocaleString() }}</output>
        </div>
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
          <dd>= round({{ MAX_ROUND_SCORE.toLocaleString() }} × e<sup>−<template v-if="bends">({{ unit.name }} ÷ Scale)<sup>Power</sup></template><template v-else>{{ unit.name }} ÷ {{ timed ? 'Scale' : inUnits(DISTANCE_SCALE_KM) }}</template></sup>)</dd>
          <template v-if="timed">
            <dt class="font-bold">Scale</dt>
            <dd>= {{ inUnits(DISTANCE_SCALE_KM) }} × √({{ USUAL_SECONDS / 60 }} ÷ minutes)</dd>
          </template>
          <template v-if="bends">
            <dt class="font-bold">Power</dt>
            <dd>= √({{ USUAL_SECONDS / 60 }} ÷ minutes), from {{ LOWEST_POWER }} to 1</dd>
          </template>
          <template v-if="fast">
            <dt class="font-bold">Speed</dt>
            <dd v-if="curve">= {{ left / 100 }} + {{ speedLoss(rules.scoring) }} × (e<sup>−{{ curve }} × Used</sup> − e<sup>−{{ curve }}</sup>) ÷ (1 − e<sup>−{{ curve }}</sup>)</dd>
            <dd v-else>= 1 − {{ speedLoss(rules.scoring) }} × seconds ÷ {{ choose ? 'time limit' : limit }}</dd>
            <template v-if="curve">
              <dt class="font-bold">Used</dt>
              <dd>= seconds ÷ {{ choose ? 'time limit' : limit }}</dd>
            </template>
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
          <template v-if="timed">Scale is {{ inUnits(distanceScale(rules)) }}<template v-if="bends"> and Power is {{ Number(power.toFixed(2)) }}</template> for {{ lasting }}. Anything over {{ LONGEST_SECONDS / 60 }} minutes, or no limit, counts as {{ LONGEST_SECONDS / 60 }}, and anything under {{ describeLimit(SHORTEST_SECONDS) }} as {{ SHORTEST_SECONDS / 60 }}.{{ ' ' }}</template>
          <i>e</i> is about 2.718, so {{ power === 1 ? 'every extra' : 'the first' }} 1,000 {{ unit.name }} {{ power === 1 ? 'leaves' : 'leave' }} about {{ kept }}% of the distance points.
          <template v-if="fast">
            Seconds are whole seconds after the {{ FREE_LOOK_SECONDS }}-second free look, so Speed is 1 until it ends{{ choose ? '. The time limit is in seconds too' : '' }}. Speed is rounded to two decimals.
          </template>
          <template v-if="penalties">max(0, …) means {{ latitude ? "penalties can't take points" : "a round can't go" }} below 0.</template>
          <template v-if="latitude">{{ ' ' }}min(Penalties, …) means the bonus can't be more than the penalties.
            Latitude is 0 past {{ LATITUDE.range }}°{{ choose ? ', or in any game but No move World' : '' }}. Degrees
            are rounded to one decimal.</template>
        </p>
      </section>

      <div :class="[ui.note, ui.small]">
        <b>Example:</b> {{ missName }} away<template v-if="bonuses">, in the right {{ place }}</template><template v-if="penalties">, in the wrong {{ place }}<template v-if="world"> but on the right continent</template></template><template v-if="example.latitudeBonus">, {{ EXAMPLE_LATITUDE }}° too far north</template><template v-if="fast">, with a {{ limitWord }} limit</template><br />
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
