<script setup>
import { computed } from 'vue'
import { countriesFound, PICKABLE_COUNTRIES, streakNow } from '../../lib/badges'
import { dayIn } from '../../lib/daily'
import { usePlayerStore } from '../../stores/player'
import { ui } from '../../lib/ui'

/** Your daily streak and how many countries you've guessed right, for Badges and Settings. */
const player = usePlayerStore()
const streak = computed(() => streakNow(player.saved.streak, dayIn()))
const best = computed(() => player.saved.streak?.best ?? 0)
</script>

<template>
  <div class="grid gap-1">
    <p class="font-semibold">
      <template v-if="streak">🔥 {{ streak }} {{ streak === 1 ? 'day' : 'days' }} in a row · best {{ best }}</template>
      <template v-else>No daily streak going{{ best ? ` · best ${best}` : '' }}</template>
    </p>
    <p :class="ui.muted">{{ countriesFound(player.saved) }} of {{ PICKABLE_COUNTRIES.size }} countries guessed right</p>
  </div>
</template>
