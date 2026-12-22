<script setup>
import { computed, watch } from 'vue'
import { currentUser } from '../../lib/firebase'
import { retryListings, unlisted } from '../../lib/myChallenges'
import { ui } from '../../lib/ui'

/** Says which challenges couldn't be saved to the player's own list. Showing up also tries them again. */
const uid = computed(() => currentUser.value?.uid)
const codes = computed(() => Object.keys(unlisted.value).filter((code) => unlisted.value[code] === uid.value))
watch(uid, (id) => id && retryListings(id), { immediate: true })
</script>

<template>
  <div v-if="codes.length" role="alert" :class="[ui.note, ui.small]">
    <p v-for="code in codes" :key="code">
      Challenge {{ code }} couldn't be added to your list. Keep its code or link, so you can still open it.
    </p>
    <button type="button" class="py-1 font-semibold underline" @click="retryListings(uid)">Try again</button>
  </div>
</template>
