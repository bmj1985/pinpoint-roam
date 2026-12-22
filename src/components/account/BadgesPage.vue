<script setup>
import { computed } from 'vue'
import { currentUser } from '../../lib/firebase'
import { BADGES, CLOSE_TRACKS, TRACKS, trackLevel } from '../../lib/badges'
import { leave, leaveLabel } from '../../lib/route'
import { usePlayerStore } from '../../stores/player'
import AccountBar from './AccountBar.vue'
import LevelProgress from './LevelProgress.vue'
import StreakLines from './StreakLines.vue'
import { ui } from '../../lib/ui'

/**
 * Your daily streak and every badge, earned or still to get. One column on
 * phones; two on tablets, with Close guesses beside the other three with
 * levels; three on computers, with Close guesses across the whole width.
 */
const player = usePlayerStore()
const earnedOn = (id) => player.saved.badges?.[id]
const shown = (tracks) => tracks.map((t) => ({ ...t, ...trackLevel(t, player.saved) }))
const tracks = computed(() => shown(TRACKS.filter((t) => !CLOSE_TRACKS.includes(t))))
const close = computed(() => shown(CLOSE_TRACKS))
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const earnedDate = ({ tier }) => (tier ? date.format(earnedOn(tier.id)) : '')
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, ui.cardNarrow, currentUser && 'md:max-w-[700px] lg:max-w-[960px]']">
      <h1 :class="ui.title">Badges</h1>
      <AccountBar />
      <template v-if="currentUser">
        <StreakLines class="text-center" />
        <ul class="grid gap-2 md:grid-cols-2 md:gap-3 lg:grid-cols-3">
          <li
            v-for="t in tracks"
            :key="t.id"
            class="flex items-center gap-3 rounded-[10px] border-2 px-3 py-2 text-left md:col-start-1 lg:col-start-auto"
            :class="t.tier ? 'border-brand bg-white' : 'border-[#e5e0cf]'"
          >
            <span class="text-[1.6rem]" :class="!t.tier && 'opacity-60 grayscale'" aria-hidden="true">{{ t.icon }}</span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ t.tier?.name ?? t.name }}</span>
              <span :class="[ui.muted, ui.small, 'block']">{{ t.about }}</span>
              <LevelProgress :track="t" :earned="earnedDate(t)" />
            </span>
          </li>
          <li
            class="flex items-start gap-3 rounded-[10px] border-2 px-3 py-2 text-left md:col-start-2 md:row-span-3 md:row-start-1 lg:col-span-full lg:row-auto"
            :class="close.some((t) => t.tier) ? 'border-brand bg-white' : 'border-[#e5e0cf]'"
          >
            <span class="text-[1.6rem]" :class="!close.some((t) => t.tier) && 'opacity-60 grayscale'" aria-hidden="true">📏</span>
            <span class="grid min-w-0 flex-1 gap-2 md:self-stretch md:content-between lg:grid-cols-3 lg:gap-x-6">
              <span class="lg:col-span-full">
                <span class="block font-semibold">Close guesses</span>
                <span :class="[ui.muted, ui.small, 'block']">Put your pin close to the place, in any country</span>
              </span>
              <span v-for="t in close" :key="t.id" role="group" :aria-label="t.name" class="block">
                <span :class="[ui.small, 'block font-semibold']">{{ t.tier?.name ?? t.name }}</span>
                <LevelProgress :track="t" :earned="earnedDate(t)" />
              </span>
            </span>
          </li>
          <li
            v-for="b in BADGES"
            :key="b.id"
            class="flex items-center gap-3 rounded-[10px] border-2 px-3 py-2 text-left"
            :class="earnedOn(b.id) ? 'border-brand bg-white' : 'border-[#e5e0cf]'"
          >
            <span class="text-[1.6rem]" :class="!earnedOn(b.id) && 'opacity-60 grayscale'" aria-hidden="true">{{ b.icon }}</span>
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
      <button class="mx-auto w-full max-w-[356px]" :class="ui.btn" @click="leave('badges')">{{ leaveLabel }}</button>
    </div>
  </main>
</template>
