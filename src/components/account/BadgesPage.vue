<script setup>
import { currentUser } from '../../lib/firebase'
import { BADGES } from '../../lib/badges'
import { leave, leaveLabel } from '../../lib/route'
import { usePlayerStore } from '../../stores/player'
import AccountBar from './AccountBar.vue'
import StreakLines from './StreakLines.vue'
import { ui } from '../../lib/ui'

/** Your daily streak and every badge, earned or still to get. */
const player = usePlayerStore()
const earnedOn = (id) => player.saved.badges?.[id]
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, ui.cardNarrow]">
      <h1 :class="ui.title">Badges</h1>
      <AccountBar />
      <template v-if="currentUser">
        <StreakLines class="text-center" />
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
      <button :class="ui.btn" @click="leave('badges')">{{ leaveLabel }}</button>
    </div>
  </main>
</template>
