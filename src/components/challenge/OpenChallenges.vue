<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { database, getDb } from '../../lib/firebase'
import { openChallenges } from '../../lib/openChallenges'
import { formatCountdown } from '../../lib/time'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'
import { useHiddenStore } from '../../stores/hidden'
import HiddenNote from './HiddenNote.vue'
import RemoveChallenge from './RemoveChallenge.vue'

/**
 * The open challenges you created or joined. Others are found by their link
 * or code: the database won't list them (see database.rules.json). Stays up to
 * date while it's on screen.
 */
const ACTIONS = { new: 'Play', started: 'Carry on', finished: 'See scores' }

const ch = useChallengeStore()
const hidden = useHiddenStore()
const mine = ref(null) // { code: closesAt }
const data = ref({}) // the open ones, by code; null for one that couldn't be read
const failed = ref(false)
const now = ref(Date.now())
const open = computed(() => Object.keys(mine.value ?? {}).filter((code) => mine.value[code] > now.value && !hidden.codes[code]))
const loading = computed(() => !mine.value || !hidden.loaded || open.value.some((code) => !(code in data.value)))
const list = computed(() => openChallenges(Object.fromEntries(Object.entries(data.value).filter(([code, c]) => c && !hidden.codes[code])), ch.uid, now.value))

// This list is only shown to someone signed in, so Firebase and its database functions are loaded (see firebase.js).
const { onValue, ref: dbRef } = database
const stops = new Map()
const stop = onValue(dbRef(getDb(), `myChallenges/${ch.uid}`), (snap) => (mine.value = snap.val() ?? {}), () => (failed.value = true))
watch(open, (codes) => {
  for (const code of codes) {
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
  <fieldset :class="ui.box">
    <legend :class="ui.legend">Your open challenges</legend>
    <p v-if="failed" :class="[ui.muted, ui.small]">Couldn't load your challenges. You can still use a link or code.</p>
    <p v-else-if="loading" :class="[ui.muted, ui.small]">Loading…</p>
    <p v-else-if="!list.length" :class="[ui.muted, ui.small]">None right now. Open one with its link or code, or start one below.</p>
    <ul v-else class="-my-2 max-h-80 divide-y lg:max-h-[max(9rem,calc(100dvh-33rem))] divide-[#e5e0cf] overflow-y-auto">
      <li v-for="c in list" :key="c.code" class="flex items-center justify-between gap-3 py-2">
        <div class="min-w-0" :class="ui.small">
          <p v-if="c.name" class="text-[1rem] font-bold wrap-anywhere">{{ c.name }}<span v-if="c.creator" class="text-[0.85rem] font-normal text-[#6b7280]"> · {{ c.creator }}</span></p>
          <p :class="!c.name && 'font-semibold'">{{ c.about }}<span v-if="!c.name && c.creator" class="font-normal text-[#6b7280]"> · {{ c.creator }}</span></p>
          <p :class="ui.muted">Closes in {{ formatCountdown(c.closesAt - now) }} · {{ c.finished }} finished</p>
          <RemoveChallenge
            v-if="c.removal"
            :code="c.code" :name="c.name || c.about" :removal="c.removal" :played="c.mine !== 'new'"
            :class="[ui.muted, 'block']"
          />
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
    <HiddenNote />
  </fieldset>
</template>
