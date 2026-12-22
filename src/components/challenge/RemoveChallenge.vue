<script setup>
import { nextTick, ref } from 'vue'
import { deleteChallenge } from '../../lib/removeChallenge'
import { ui } from '../../lib/ui'
import { useHiddenStore } from '../../stores/hidden'

/** The small Delete or Hide link on a challenge you created (see removalFor). Deleting asks first; hiding can be undone. */
const props = defineProps({
  code: { type: String, required: true },
  name: { type: String, required: true },
  removal: { type: String, required: true }, // 'delete' | 'hide'
  played: Boolean, // whether you have a result in it
})
const emit = defineEmits(['deleted'])

const hidden = useHiddenStore()
const dialog = ref(null)
const asking = ref(false) // the question is only on the page while it's up
const busy = ref(false)
const error = ref('')

async function attempt(action, failed) {
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch {
    error.value = failed
  } finally {
    busy.value = false
  }
}
async function press() {
  if (props.removal === 'hide') return attempt(() => hidden.hide(props.code, props.name), "Couldn't hide it. Try again.")
  error.value = ''
  asking.value = true
  await nextTick()
  dialog.value.showModal()
}
const remove = () => attempt(async () => {
  if (!(await deleteChallenge(props.code))) {
    error.value = "Someone else has started it, so it can't be deleted any more. You can hide it from your lists instead."
    return
  }
  dialog.value?.close()
  emit('deleted', props.code)
}, "The challenge couldn't be deleted. Check your connection and try again.")
</script>

<template>
  <span>
    <button
      type="button"
      :class="[ui.tapLink, 'py-1 underline']"
      :disabled="busy"
      :aria-label="`${removal === 'hide' ? 'Hide' : 'Delete'} ${name}`"
      @click="press"
    >{{ removal === 'hide' ? 'Hide' : 'Delete' }}</button>
    <span v-if="error && !asking" role="alert" class="text-urgent"> {{ error }}</span>

    <dialog v-if="asking" ref="dialog" :class="ui.dialog" aria-label="Delete challenge" @cancel="busy && $event.preventDefault()" @close="asking = false; error = ''">
      <div class="grid gap-3 p-6 text-[1rem]">
        <h2 class="text-[1.3rem] font-bold wrap-anywhere">Delete {{ name }}?</h2>
        <p>
          Its link and code stop working, and it can't be brought back.
          <template v-if="played">Your own result goes too.</template>
        </p>
        <p v-if="error" role="alert" :class="[ui.small, 'text-urgent']">{{ error }}</p>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" :class="ui.btn" :disabled="busy" @click="dialog.close()">Cancel</button>
          <button type="button" :class="[ui.btn, 'border-urgent! bg-urgent! text-white!']" :disabled="busy" @click="remove">
            {{ busy ? 'Deleting…' : 'Delete challenge' }}
          </button>
        </div>
      </div>
    </dialog>
  </span>
</template>
