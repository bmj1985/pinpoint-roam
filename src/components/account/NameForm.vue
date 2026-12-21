<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { accountDetails, currentUser, saveName } from '../../lib/firebase'
import { chosenName, FIRST_NAME_LENGTH, shortName, splitName } from '../../lib/playerNames'
import { ui } from '../../lib/ui'

/** The first name and last initial other players see. */
const form = reactive(splitName(currentUser.value.name))
const chosen = computed(() => chosenName(form))
const changed = computed(() => chosen.value.name !== shortName(currentUser.value?.name))
const googleName = computed(() => currentUser.value && accountDetails()?.googleName)
const saving = ref(false)
const saved = ref(false)
const error = ref('')
watch(form, () => (saved.value = false), { flush: 'sync' })

async function save(name) {
  saving.value = true
  error.value = ''
  try {
    await saveName(name)
    Object.assign(form, splitName(name))
    saved.value = true
  } catch {
    error.value = "Your name couldn't be saved. Please try again."
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <fieldset :class="ui.box">
    <legend :class="ui.legend">Name on leaderboards</legend>
    <form class="grid gap-[0.7rem]" @submit.prevent="save(chosen.name)">
      <div class="grid grid-cols-[minmax(0,1fr)_6rem] items-end gap-2">
        <label :class="ui.label">
          First name
          <input v-model="form.first" :class="ui.input" :maxlength="FIRST_NAME_LENGTH" autocomplete="off" />
        </label>
        <label :class="ui.label">
          Last initial
          <input v-model="form.initial" :class="[ui.input, 'uppercase']" maxlength="1" autocomplete="off" autocapitalize="characters" />
        </label>
      </div>
      <p v-if="chosen.error" :class="[ui.small, 'text-urgent']">{{ chosen.error }}</p>
      <p v-else :class="ui.small">Shows as <b>{{ shortName(chosen.name) }}</b></p>
      <button :class="ui.btnPrimary" :disabled="saving || !!chosen.error || !changed">Save name</button>
    </form>
    <button
      v-if="googleName && googleName !== currentUser?.name"
      type="button"
      class="justify-self-start text-[0.85rem] underline"
      :disabled="saving"
      @click="save(googleName)"
    >Use my Google name</button>
    <p v-if="saved" role="status" :class="[ui.small, 'font-semibold text-brand']">Saved</p>
    <p v-if="error" role="alert" :class="[ui.small, 'text-urgent']">{{ error }}</p>
    <p :class="[ui.muted, ui.small]">Challenges you've already finished keep the name you had then.</p>
  </fieldset>
</template>
