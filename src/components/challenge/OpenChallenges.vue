<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { database, getDb } from '../../lib/firebase'
import { joinableChallenges, openChallenges } from '../../lib/openChallenges'
import { formatCountdown } from '../../lib/time'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'
import { useHiddenStore } from '../../stores/hidden'
import HiddenNote from './HiddenNote.vue'
import ListSwitch from './ListSwitch.vue'
import RemoveChallenge from './RemoveChallenge.vue'

/**
 * The open challenges you created or joined. With `everyone`, the ones listed
 * for everyone that you aren't in yet, or nothing if there are none. Any
 * others are found by their link or code: the database won't list them (see
 * database.rules.json). Stays up to date while it's on screen.
 */
const props = defineProps({ everyone: Boolean })
const ACTIONS = { new: 'Play', started: 'Carry on', finished: 'See scores' }

const ch = useChallengeStore()
const hidden = useHiddenStore()
const codes = ref(null) // { code: closesAt }
const data = ref({}) // the open ones, by code; null for one that couldn't be read
const failed = ref(false)
/** The "Show hidden" link takes a line below your own list. */
const hasHidden = computed(() => !props.everyone && Object.keys(hidden.codes).length > 0)
const now = ref(Date.now())
const open = computed(() => Object.keys(codes.value ?? {}).filter((code) => codes.value[code] > now.value && !hidden.codes[code]))
const loading = computed(() => !codes.value || !hidden.loaded || open.value.some((code) => !(code in data.value)))
const list = computed(() => (props.everyone ? joinableChallenges : openChallenges)(Object.fromEntries(Object.entries(data.value).filter(([code, c]) => c && !hidden.codes[code])), ch.uid, now.value))

// This list is only shown to someone signed in, so Firebase and its database functions are loaded (see firebase.js).
const { onValue, orderByValue, query, ref: dbRef, startAt } = database
const source = props.everyone
  ? query(dbRef(getDb(), 'listedChallenges'), orderByValue(), startAt(Date.now())) // closed ones stay on it
  : dbRef(getDb(), `myChallenges/${ch.uid}`)
const stops = new Map()
const stop = onValue(source, (snap) => (codes.value = snap.val() ?? {}), () => (failed.value = true))
watch(open, (shown) => {
  for (const code of shown) {
    if (stops.has(code)) continue
    const keep = (c) => (data.value = { ...data.value, [code]: c })
    stops.set(code, onValue(dbRef(getDb(), `challenges/${code}`), (snap) => keep(snap.val()), () => keep(null)))
  }
})
const clock = setInterval(() => (now.value = Date.now()), 1000)
onUnmounted(() => {
  stop()
  stops.forEach((off) => off())
  clearInterval(clock)
})
</script>

<template>
  <fieldset v-if="!everyone || list.length" :class="[ui.box, 'content-start']">
    <legend :class="ui.legend">{{ everyone ? 'Open to everyone' : 'Your open challenges' }}</legend>
    <p v-if="failed" :class="[ui.muted, ui.small]">Couldn't load your challenges. You can still use a link or code.</p>
    <p v-else-if="loading" :class="[ui.muted, ui.small]">Loading…</p>
    <p v-else-if="!list.length" :class="[ui.muted, ui.small]">None right now. Open one with its link or code, or start one below.</p>
    <!-- On computers the list takes the height the rest of the start card leaves, and two columns where there's the width. -->
    <ul v-else class="-my-2 max-h-80 overflow-y-auto lg:grid lg:grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] lg:gap-x-8" :class="hasHidden ? 'lg:max-h-[max(calc(7rem-var(--below,0rem)*0.35),calc(100dvh-37rem-var(--below,0rem)))] low:max-h-[max(calc(7rem-var(--below,0rem)*0.35),calc(100dvh-35rem-var(--below,0rem)))]' : 'lg:max-h-[max(calc(9rem-var(--below,0rem)*0.35),calc(100dvh-34.5rem-var(--below,0rem)))] low:max-h-[max(calc(9rem-var(--below,0rem)*0.35),calc(100dvh-32.5rem-var(--below,0rem)))]'">
      <li v-for="c in list" :key="c.code" class="-mt-px border-t border-[#e5e0cf] flex items-center justify-between gap-3 py-2">
        <div class="min-w-0 lg:self-start" :class="ui.small">
          <p v-if="c.name" class="text-[1rem] font-bold wrap-anywhere">{{ c.name }}<span v-if="c.creator" class="text-[0.85rem] font-normal text-[#6b7280]"> · {{ c.creator }}</span></p>
          <p :class="!c.name && 'font-semibold'">{{ c.about }}<span v-if="!c.name && c.creator" class="font-normal text-[#6b7280]"> · {{ c.creator }}</span></p>
          <p :class="ui.muted">Closes in {{ formatCountdown(c.closesAt - now) }} · {{ c.finished }} finished</p>
          <p v-if="c.listed && !everyone" :class="ui.muted">Listed for everyone</p>
          <!-- Only on challenges you created. -->
          <div v-if="c.removal" :class="[ui.muted, 'flex flex-wrap gap-x-4']">
            <ListSwitch :code="c.code" :name="c.name || c.about" :closes-at="c.closesAt" :listed="c.listed" />
            <RemoveChallenge :code="c.code" :name="c.name || c.about" :removal="c.removal" :played="c.mine !== 'new'" />
          </div>
        </div>
        <button
          class="flex-none rounded-full border-2 px-3 py-1 text-[0.9rem] font-semibold disabled:opacity-55"
          :class="c.mine === 'finished' ? 'border-ink bg-white' : 'border-brand bg-brand text-white'"
          :disabled="!!ch.busy"
          :aria-label="`${ACTIONS[c.mine]}: ${c.name || c.about}`"
          @click="ch.open(c.code)"
        >
          {{ ACTIONS[c.mine] }}
        </button>
      </li>
    </ul>
    <HiddenNote v-if="!everyone" open :now="now" />
  </fieldset>
</template>
