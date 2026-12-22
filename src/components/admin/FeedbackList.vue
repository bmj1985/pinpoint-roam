<script setup>
import { computed, ref } from 'vue'
import { feedbackList, KINDS, setDone } from '../../lib/feedback'
import { ui } from '../../lib/ui'

/** Bug reports and feature requests on the admin page. `all` is the database's list, or null if it can't be read. */
const props = defineProps({ all: { type: Object, default: null } })
const emit = defineEmits(['changed'])
const showDone = ref(false)
const busy = ref(false)
const error = ref('')
const list = computed(() => feedbackList(props.all))
const open = computed(() => list.value.filter((f) => !f.done))
const shown = computed(() => (showDone.value ? list.value : open.value))
const when = (time) => new Date(time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

async function mark(item) {
  busy.value = true
  error.value = ''
  try {
    await setDone(item, !item.done)
    emit('changed', item, !item.done)
  } catch {
    error.value = "That couldn't be saved. Please try again."
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
    <h2 class="text-[1.2rem] font-bold">Feedback ({{ open.length }} open)</h2>
    <label class="flex items-center gap-2 text-[0.85rem]"><input v-model="showDone" type="checkbox" /> Show done</label>
  </div>
  <p :class="[ui.muted, ui.small]">Bug reports and feature requests players sent from Settings, whatever the period chosen above.</p>
  <p v-if="error" role="alert" class="text-urgent">{{ error }}</p>
  <ul v-if="shown.length" class="grid max-h-[32rem] grid-cols-[minmax(0,1fr)] overflow-y-auto">
    <li v-for="f in shown" :key="`${f.uid}/${f.id}`" class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-t border-[#e5e0cf] py-3">
      <div class="min-w-0 flex-[1_1_16rem]" :class="f.done && 'opacity-60'">
        <p :class="ui.small"><b>{{ f.kind === 'bug' ? '🐞' : '💡' }} {{ KINDS[f.kind]?.name }}</b> · {{ f.name }} · {{ when(f.at) }}</p>
        <p class="mt-1 wrap-anywhere whitespace-pre-wrap">{{ f.text }}</p>
        <p v-if="f.browser" :class="[ui.muted, 'mt-1 text-[0.8rem] wrap-anywhere']">{{ f.size }} · {{ f.browser }}</p>
      </div>
      <button type="button" class="rounded-full border border-[#d1d5db] bg-white px-3 py-1 text-[0.85rem]" :disabled="busy" @click="mark(f)">
        {{ f.done ? 'Open again' : 'Mark done' }}
      </button>
    </li>
  </ul>
  <p v-else :class="ui.muted">{{ list.length ? 'Nothing open.' : 'Nothing sent yet.' }}</p>
</template>
