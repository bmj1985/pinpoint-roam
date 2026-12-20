<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { database, getDb } from '../../lib/firebase'
import { openChallenges } from '../../lib/openChallenges'
import { formatCountdown } from '../../lib/time'
import { useChallengeStore } from '../../stores/challenge'
import { ui } from '../../lib/ui'

/**
 * Every challenge that's still open, for any signed-in player to join. Stays
 * up to date while it's on screen. The database only allows this exact kind of
 * query: challenges by closing time, from now on (see database.rules.json).
 *
 * The half millisecond matters. Firebase refuses everyone but admins when the
 * start time is a whole number: the rule's check on query.startAt fails. Admins
 * skip that check, so test changes here as a player who isn't one.
 */
const ACTIONS = { new: 'Join', started: 'Carry on', finished: 'See scores' }

const ch = useChallengeStore()
const data = ref(null)
const loading = ref(true)
const failed = ref(false)
const now = ref(Date.now())
const list = computed(() => openChallenges(data.value, ch.uid, now.value))

// This list is only shown to someone signed in, so Firebase and its database functions are loaded (see firebase.js).
const { onValue, orderByChild, query, ref: dbRef, startAt } = database
const stop = onValue(
  query(dbRef(getDb(), 'challenges'), orderByChild('closesAt'), startAt(Date.now() + 0.5)),
  (snap) => {
    data.value = snap.val()
    now.value = Date.now()
    loading.value = false
  },
  () => {
    failed.value = true
    loading.value = false
  },
)
const clock = setInterval(() => (now.value = Date.now()), 1000)
onUnmounted(() => {
  stop()
  clearInterval(clock)
})
</script>

<template>
  <fieldset :class="ui.box">
    <legend :class="ui.legend">Open challenges</legend>
    <p v-if="loading" :class="[ui.muted, ui.small]">Loading…</p>
    <p v-else-if="failed" :class="[ui.muted, ui.small]">Couldn't load the open challenges. You can still use a code.</p>
    <p v-else-if="!list.length" :class="[ui.muted, ui.small]">None right now. Start one below.</p>
    <ul v-else class="-my-2 max-h-80 divide-y divide-[#e5e0cf] overflow-y-auto">
      <li v-for="c in list" :key="c.code" class="flex items-center justify-between gap-3 py-2">
        <div class="min-w-0" :class="ui.small">
          <p v-if="c.name" class="text-[1rem] font-bold wrap-anywhere">{{ c.name }}</p>
          <p :class="!c.name && 'font-semibold'">{{ c.about }}</p>
          <p :class="ui.muted">Closes in {{ formatCountdown(c.closesAt - now) }} · {{ c.finished }} finished</p>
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
  </fieldset>
</template>
