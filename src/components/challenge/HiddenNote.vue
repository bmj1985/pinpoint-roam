<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { currentUser, database, getDb } from '../../lib/firebase'
import { listChallenge } from '../../lib/myChallenges'
import { describeSettings } from '../../lib/openChallenges'
import { formatCountdown } from '../../lib/time'
import { ui } from '../../lib/ui'
import { useHiddenStore } from '../../stores/hidden'

/**
 * Goes under a list of challenges. Says which one was just hidden, with Undo,
 * until you leave the screen, and shows the others you've hidden that belong
 * on that list, so they can be brought back at any time: with `open`, the ones
 * still open, and otherwise the closed ones.
 */
const props = defineProps({ open: Boolean, now: { type: Number, default: () => Date.now() } })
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
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const rows = computed(() => codes.value
  .filter((code) => read.value[code] && (read.value[code].closesAt > props.now) === props.open)
  .map((code) => {
    const { name, closesAt, settings } = read.value[code]
    return { code, closesAt, name: name || describeSettings(settings), status: props.open ? `Closes in ${formatCountdown(closesAt - props.now)}` : `Closed ${date.format(closesAt)}` }
  })
  .sort((a, b) => (props.open ? a.closesAt - b.closesAt : b.closesAt - a.closesAt)))

// Which list one belongs on is only known once it's read.
watch(codes, () => {
  for (const code of codes.value) {
    if (code in read.value) continue
    const keep = (c) => (read.value = { ...read.value, [code]: c })
    database.get(database.ref(getDb(), `challenges/${code}`)).then((snap) => keep(snap.val()), () => keep(null))
  }
}, { immediate: true })
watch(() => rows.value.length, (n) => n || (showing.value = false))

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
  <div v-if="rows.length" :class="ui.small">
    <button type="button" :class="[ui.muted, 'py-1 underline']" :aria-expanded="showing" @click="showing = !showing">
      {{ showing ? 'Hidden' : 'Show hidden' }} challenges ({{ rows.length }})<span v-if="showing" aria-hidden="true"> ▴</span>
    </button>
    <template v-if="showing">
      <ul class="max-h-60 divide-y divide-[#e5e0cf] overflow-y-auto">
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
