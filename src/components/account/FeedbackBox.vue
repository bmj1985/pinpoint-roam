<script setup>
import { computed, nextTick, reactive, ref } from 'vue'
import { authReady, currentUser } from '../../lib/firebase'
import { KINDS, MOST_REPORTS, sendFeedback, TEXT_LENGTH } from '../../lib/feedback'
import { ui } from '../../lib/ui'
import AccountBar from './AccountBar.vue'

/** The "Send feedback" button, and its window for reporting a bug or suggesting a feature. */
const dialog = ref(null)
const box = ref(null)
const form = reactive({ kind: 'bug', text: '' })
const words = computed(() => KINDS[form.kind])
const sending = ref(false)
const sent = ref('')
const error = ref('')

function open() {
  sent.value = ''
  error.value = ''
  dialog.value.showModal()
}
async function another() {
  sent.value = ''
  await nextTick()
  box.value?.focus()
}
async function send() {
  sending.value = true
  error.value = ''
  try {
    await sendFeedback(form.kind, form.text)
    sent.value = `Thanks! Your ${words.value.name.toLowerCase()} was sent.`
    form.text = ''
  } catch (e) {
    error.value = e.message.includes(MOST_REPORTS) ? e.message : "It couldn't be sent. Please try again."
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <button type="button" :class="[ui.btn, 'px-3! py-1! text-[0.9rem]']" @click="open">Send feedback</button>
  <dialog ref="dialog" :class="ui.dialog" aria-label="Send feedback" @cancel="sending && $event.preventDefault()">
    <div class="grid max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto p-6">
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-[1.3rem] font-bold">Send feedback</h2>
        <button type="button" :class="ui.closeBtn" aria-label="Close" :disabled="sending" @click="dialog.close()">✕</button>
      </div>
      <AccountBar v-if="!authReady || !currentUser" why="Sending feedback needs a Google account." />
      <template v-else-if="sent">
        <p role="status" class="font-semibold text-brand">{{ sent }}</p>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" :class="ui.btn" @click="another">Send another</button>
          <button type="button" :class="ui.btnPrimary" @click="dialog.close()">Done</button>
        </div>
      </template>
      <form v-else class="grid gap-3" @submit.prevent="send">
        <div role="group" aria-label="Kind of feedback" :class="ui.tabs">
          <button
            v-for="(k, kind) in KINDS"
            :key="kind"
            type="button"
            :aria-pressed="form.kind === kind"
            :class="[ui.tab, 'text-[0.9rem]', form.kind === kind && ui.tabOn]"
            :disabled="sending"
            @click="form.kind = kind"
          >{{ k.tab }}</button>
        </div>
        <label :class="ui.label">
          {{ words.question }}
          <textarea ref="box" v-model="form.text" rows="5" :class="[ui.input, 'resize-y font-normal']" :placeholder="words.hint" :maxlength="TEXT_LENGTH" :disabled="sending" />
        </label>
        <p :class="[ui.muted, ui.small]">
          Only whoever runs the game sees it, with your name<template v-if="form.kind === 'bug'">, browser and window size</template>.
        </p>
        <p v-if="error" role="alert" :class="[ui.small, 'text-urgent']">{{ error }}</p>
        <button :class="ui.btnPrimary" :disabled="sending || !form.text.trim()">{{ sending ? 'Sending…' : 'Send' }}</button>
      </form>
    </div>
  </dialog>
</template>
