<script setup>
import { computed, ref, watch } from 'vue'
import { get, ref as dbRef } from 'firebase/database'
import { currentUser, getDb } from '../../lib/firebase'
import { loadPicks, summarisePicks, worldSizes } from '../../lib/pickStats'
import { ui } from '../../lib/ui'

/** Which countries games have been to. `data` is what the admin page has read, and `now` when it did. */
const props = defineProps({
  data: { type: Object, required: true },
  span: { type: Number, required: true },
  now: { type: Number, required: true },
})

const loaded = ref(null)
const error = ref('')

watch(() => props.data, async (data) => {
  error.value = ''
  try {
    const codes = [...new Set(Object.values(data.solo ?? {}).flatMap((results) => Object.keys(results)))]
    const read = async (code) => [code, (await get(dbRef(getDb(), `soloDaily/${code}`)).catch(() => null))?.val()]
    const soloPlaces = Object.fromEntries(await Promise.all(codes.map(read)))
    const [picks, sizes] = await Promise.all([loadPicks(data, soloPlaces, currentUser.value?.uid, props.now), worldSizes()])
    if (props.data === data) loaded.value = { picks, sizes }
  } catch (e) {
    if (props.data === data) error.value = e.message
  }
}, { immediate: true })

const stats = computed(() => loaded.value && summarisePicks(loaded.value.picks, loaded.value.sizes, props.span, props.now))
const tiles = computed(() => [['Places', stats.value.places], ['Rounds played', stats.value.rounds], ['Countries', stats.value.countries.length]])
</script>

<template>
  <div>
    <h2 class="text-[1.2rem] font-bold">Where rounds take place</h2>
    <p :class="[ui.muted, ui.small]">
      The countries the game picked, for every round someone has played. A place several people played is one place and
      several rounds. Challenges and dailies you could still play are left out until you finish them or they close, so
      this can't give their places away. Single player rounds are counted from the day this section went live, without
      their scores.
    </p>
  </div>
  <p v-if="error" class="text-urgent">{{ error }}</p>
  <p v-else-if="!stats" :class="ui.muted">Working out the countries…</p>
  <p v-else-if="!stats.places" :class="ui.muted">No places in this period.</p>
  <template v-else>
    <dl class="grid grid-cols-3 gap-4">
      <div v-for="[label, value] in tiles" :key="label">
        <dt class="text-[0.85rem]">{{ label }}</dt>
        <dd class="text-[1.6rem] font-semibold">{{ value.toLocaleString() }}</dd>
      </div>
    </dl>
    <div v-if="stats.world.length">
      <h3 class="font-semibold">World, compared with even odds</h3>
      <p :class="[ui.muted, ui.small]">
        Larger countries are more likely than small ones, and recent ones sit out, which roughly cancel out in this count. Far fewer different countries
        than expected would mean the picking favors some too much. Places from before December 19, 2026 had other odds and are left out.
      </p>
      <table aria-label="World, compared with even odds" class="mt-1 w-full max-w-lg text-[0.85rem]">
        <thead>
          <tr class="text-left align-bottom text-[#6b7280]">
            <th class="font-normal">Movement</th>
            <th class="pl-3 text-right font-normal">Places</th>
            <th class="pl-3 text-right font-normal">Different countries</th>
            <th class="pl-3 text-right font-normal">Expected</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="w in stats.world" :key="w.label" class="border-t border-[#e5e0cf]">
            <td class="py-1">{{ w.label }}</td>
            <td class="py-1 text-right tabular-nums">{{ w.places.toLocaleString() }}</td>
            <td class="py-1 pl-3 text-right tabular-nums"><b>{{ w.different }}</b> of {{ w.size }}</td>
            <td class="py-1 text-right tabular-nums">about {{ w.expected }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div>
      <h3 class="font-semibold">By country</h3>
      <div class="mt-1 max-h-96 overflow-auto">
        <table aria-label="By country" class="w-full text-[0.85rem]">
          <thead>
            <tr class="text-left align-bottom text-[#6b7280]">
              <th class="font-normal">Country</th>
              <th class="pl-3 text-right font-normal">Places</th>
              <th class="pl-3 text-right font-normal">Rounds played</th>
              <th class="pl-3 text-right font-normal">Average score</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in stats.countries" :key="c.name" class="border-t border-[#e5e0cf]">
              <td class="py-1 break-words">{{ c.name }}</td>
              <td class="py-1 text-right font-semibold tabular-nums">{{ c.places.toLocaleString() }}</td>
              <td class="py-1 text-right tabular-nums">{{ c.rounds.toLocaleString() }}</td>
              <td class="py-1 text-right tabular-nums">{{ c.average?.toLocaleString() ?? '–' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </template>
</template>
