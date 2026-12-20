<script setup>
import { onMounted } from 'vue'
import { cap, capBlocks, checkCap } from '../lib/capState'
import { DAILY_CAP } from '../lib/dailyCap'
import { ui } from '../lib/ui'

/** Says when Google's daily map loads are used up, so nobody starts a game into a broken map. */
defineProps({ canCreate: { type: Boolean, default: false } })
onMounted(checkCap)
</script>

<template>
  <p v-if="capBlocks()" role="status" :class="[ui.note, ui.small, 'text-left']">
    <b>Today's free plays are used up.</b>
    The game stops at {{ DAILY_CAP }} Google map loads a day, so it never costs anything.
    Come back after {{ cap.resetAt }}.
    <template v-if="canCreate">You can still start a challenge for later.</template>
  </p>
</template>
