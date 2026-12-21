<script setup>
import { computed } from 'vue'
import { currentUser } from '../../lib/firebase'
import { BADGES, TRACKS, trackLevel } from '../../lib/badges'
import { leave, leaveLabel } from '../../lib/route'
import { usePlayerStore } from '../../stores/player'
import AccountBar from './AccountBar.vue'
import StreakLines from './StreakLines.vue'
import { ui } from '../../lib/ui'

/** Your daily streak and every badge, earned or still to get. */
const player = usePlayerStore()
const earnedOn = (id) => player.saved.badges?.[id]
const tracks = computed(() => TRACKS.map((t) => ({ ...t, ...trackLevel(t, player.saved) })))
const number = new Intl.NumberFormat('en-US')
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
            v-for="t in tracks"
            :key="t.id"
            class="flex items-center gap-3 rounded-[10px] border-2 px-3 py-2 text-left"
            :class="t.tier ? 'border-brand bg-white' : 'border-[#e5e0cf]'"
          >
            <span class="text-[1.6rem]" :class="!t.tier && 'opacity-60 grayscale'" aria-hidden="true">{{ t.icon }}</span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ t.tier?.name ?? t.name }}</span>
              <span :class="[ui.muted, ui.small, 'block']">{{ t.about }}</span>
              <span
                v-if="t.next"
                role="progressbar"
                :aria-label="`${t.name}, to ${t.next.level}`"
                :aria-valuenow="Math.min(t.count, t.next.at)"
                aria-valuemin="0"
                :aria-valuemax="t.next.at"
                class="my-1 block h-2 overflow-hidden rounded-full bg-[#e5e0cf]"
              >
                <span class="block h-full rounded-full bg-brand" :style="{ width: `${Math.min(100, (100 * t.count) / t.next.at)}%` }" />
              </span>
              <span :class="[ui.small, 'block']">
                {{ number.format(t.count) }}<template v-if="t.next"> of {{ number.format(t.next.at) }} to {{ t.next.level }}</template><template v-if="t.tier"> · Earned {{ date.format(earnedOn(t.tier.id)) }}</template>
              </span>
            </span>
          </li>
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
