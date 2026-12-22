<script setup>
import { ref } from 'vue'
import { setListed } from '../../lib/myChallenges'
import { ui } from '../../lib/ui'

/** The small link on an open challenge you created that lists it for everyone, or makes it link-only again. */
const props = defineProps({
  code: { type: String, required: true },
  name: { type: String, required: true },
  closesAt: { type: Number, required: true },
  listed: Boolean,
})
const busy = ref(false)
const failed = ref(false)
async function change() {
  busy.value = true
  failed.value = false
  try {
    await setListed(props.code, props.closesAt, !props.listed)
  } catch {
    failed.value = true
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <span>
    <button
      type="button"
      :class="[ui.tapLink, 'py-1 underline']"
      :disabled="busy"
      :aria-label="listed ? `Make ${name} link-only` : `List ${name} for everyone`"
      @click="change"
    >{{ listed ? 'Make link-only' : 'List for everyone' }}</button>
    <span v-if="failed" role="alert" class="text-urgent"> Couldn't change it. Try again.</span>
  </span>
</template>
