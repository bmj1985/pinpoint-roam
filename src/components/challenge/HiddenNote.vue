<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { currentUser, database, getDb } from '../../lib/firebase'
import { listChallenge } from '../../lib/myChallenges'
import { describeSettings } from '../../lib/openChallenges'
import { ui } from '../../lib/ui'
import { useHiddenStore } from '../../stores/hidden'

/**
 * Goes under a list of challenges. Says which one was just hidden, with Undo,
 * until you leave the screen, and shows everything you've hidden, open or
 * closed, so that it can be brought back at any time.
 */
const hidden = useHiddenStore()
const failed = ref(false)
onUnmounted(hidden.forgetLast)
async function undo() {
  failed.value = false
  await hidden.undo().catch(() => (failed.value = true))
}

const showing = ref(false)
const read = ref({}) // the hidden challenges by code; null for one that's gone or couldn't be read
const busy = ref(false)
const unhideFailed = ref(false)
const codes = computed(() => Object.keys(hidden.codes))
const loading = computed(() => codes.value.some((code) => !(code in read.value)))
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const rows = computed(() => codes.value
  .filter((code) => read.value[code])
  .map((code) => {
    const { name, closesAt, settings } = read.value[code]
    return { code, closesAt, name: name || describeSettings(settings), status: closesAt > Date.now() ? 'Still open' : `Closed ${date.format(closesAt)}` }
  })
  .sort((a, b) => b.closesAt - a.closesAt))

watch([showing, codes], () => {
  if (!codes.value.length) showing.value = false
  if (!showing.value) return
  for (const code of codes.value) {
    if (code in read.value) continue
    const keep = (c) => (read.value = { ...read.value, [code]: c })
    database.get(database.ref(getDb(), `challenges/${code}`)).then((snap) => keep(snap.val()), () => keep(null))
  }
})

async function unhide({ code, closesAt }) {
  busy.value = true
  unhideFailed.value = false
  try {
    await hidden.unhide(code)
    listChallenge(currentUser.value?.uid, code, closesAt) // in case it was missing there too
  } catch {
    unhideFailed.value = true
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <p v-if="hidden.last" role="status" :class="[ui.small, 'wrap-anywhere']">
    {{ hidden.last.name }} is hidden from your lists. It still counts in All-time.
    <button type="button" class="font-semibold underline" @click="undo">Undo</button>
    <template v-if="failed"> Couldn't undo it. Try again.</template>
  </p>
  <div v-if="codes.length" :class="ui.small">
    <button type="button" :class="[ui.muted, 'py-1 underline']" :aria-expanded="showing" @click="showing = !showing">
      {{ showing ? 'Hidden' : 'Show hidden' }} challenges ({{ codes.length }})<span v-if="showing" aria-hidden="true"> ▴</span>
    </button>
    <template v-if="showing">
      <p v-if="loading" :class="ui.muted">Loading…</p>
      <p v-else-if="!rows.length" :class="ui.muted">Couldn't find them. They may have been deleted.</p>
      <ul v-else class="max-h-60 divide-y divide-[#e5e0cf] overflow-y-auto">
        <li v-for="c in rows" :key="c.code" class="flex items-center justify-between gap-3 py-2">
          <span class="min-w-0">
            <span class="block font-bold wrap-anywhere">{{ c.name }}</span>
            <span :class="ui.muted">{{ c.status }}</span>
          </span>
          <button
            type="button"
            class="flex-none rounded-full border-2 border-ink bg-white px-3 py-1 font-semibold disabled:opacity-55"
            :disabled="busy"
            :aria-label="`Unhide ${c.name}`"
            @click="unhide(c)"
          >Unhide</button>
        </li>
      </ul>
      <p v-if="unhideFailed" role="alert" class="text-urgent">Couldn't bring it back. Try again.</p>
    </template>
  </div>
</template>
