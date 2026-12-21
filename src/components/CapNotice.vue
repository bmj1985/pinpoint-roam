<script setup>
import { onMounted } from 'vue'
import { cap, capBlocks, checkCap } from '../lib/capState'
import { ui } from '../lib/ui'

/** Says when the day's free Google loads are used up, so nobody starts a game into a broken map. */
defineProps({ canCreate: { type: Boolean, default: false } })
onMounted(checkCap)
</script>

<template>
  <p v-if="capBlocks()" role="status" :class="[ui.note, ui.small, 'text-left']">
    <b>Today's free plays are used up.</b>
    Today's limit is {{ cap.limit.toLocaleString() }} Google map and Street View loads, to keep the game free.
    Come back after {{ cap.resetAt }} your time.
    <template v-if="canCreate">You can still start a challenge for later.</template>
  </p>
</template>
