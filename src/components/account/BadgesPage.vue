<script setup>
import { computed } from 'vue'
import { currentUser } from '../../lib/firebase'
import { BADGES, countriesPlayed, PICKABLE_COUNTRIES, streakNow } from '../../lib/badges'
import { dayIn } from '../../lib/daily'
import { leave } from '../../lib/route'
import { usePlayerStore } from '../../stores/player'
import AccountBar from './AccountBar.vue'
import { ui } from '../../lib/ui'

/** Your daily streak and every badge, earned or still to get. */
const player = usePlayerStore()
const streak = computed(() => streakNow(player.saved.streak, dayIn()))
const best = computed(() => player.saved.streak?.best ?? 0)
const earnedOn = (id) => player.saved.badges?.[id]
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, ui.cardNarrow]">
      <h1 :class="ui.title">Badges</h1>
      <AccountBar />
      <template v-if="currentUser">
        <p class="text-center font-semibold">
          <template v-if="streak">🔥 {{ streak }} {{ streak === 1 ? 'day' : 'days' }} in a row · best {{ best }}</template>
          <template v-else>No daily streak going{{ best ? ` · best ${best}` : '' }}</template>
        </p>
        <p :class="[ui.muted, 'text-center']">{{ countriesPlayed(player.saved) }} of {{ PICKABLE_COUNTRIES.size }} countries played</p>
        <ul class="grid gap-2">
          <li
            v-for="b in BADGES"
            :key="b.id"
            class="flex items-center gap-3 rounded-[10px] border-2 px-3 py-2 text-left"
            :class="earnedOn(b.id) ? 'border-brand bg-white' : 'border-[#e5e0cf] opacity-60'"
          >
            <span class="text-[1.6rem]" :class="!earnedOn(b.id) && 'grayscale'" aria-hidden="true">{{ b.icon }}</span>
            <span class="min-w-0">
              <span class="block font-semibold">{{ b.name }}</span>
              <span :class="[ui.muted, ui.small, 'block']">
                {{ b.about }}<template v-if="earnedOn(b.id)"> · Earned {{ date.format(earnedOn(b.id)) }}</template>
              </span>
            </span>
          </li>
        </ul>
        <p :class="[ui.muted, ui.small, 'text-center']">Badges count challenges played from Dec 2026 on.</p>
      </template>
      <button :class="ui.btn" @click="leave('badges')">Back to menu</button>
    </div>
  </main>
</template>
