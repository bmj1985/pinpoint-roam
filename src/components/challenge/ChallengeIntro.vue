<script setup>
import { computed } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { describeSettings } from '../../lib/openChallenges'
import { formatCountdown } from '../../lib/time'
import ScoringInfo from '../ScoringInfo.vue'
import ShareBox from './ShareBox.vue'
import UnlistedNote from './UnlistedNote.vue'
import { gameHint, usesPlaces } from '../../lib/geo'
import { trackOfCode } from '../../lib/daily'
import GameBasics from '../GameBasics.vue'
import { formatHours } from '../../lib/movement'
import { leaveLabel } from '../../lib/route'
import { ui } from '../../lib/ui'
import AccountBar from '../account/AccountBar.vue'
import PlayerBadge from '../account/PlayerBadge.vue'
import CapNotice from '../CapNotice.vue'
import { capBlocks } from '../../lib/capState'
import { warmUp } from '../../lib/warmUp'

const ch = useChallengeStore()
// The clock starts with the first round, so have what it needs in by then.
warmUp(ch.settings)
const closesIn = computed(() => formatCountdown(ch.playBy - ch.now))
/** Midnight ends a daily, so a long one started late may not fit. */
const tight = computed(() => ch.isDaily && ch.settings.rounds * ch.settings.timeLimit * 1000 > ch.playBy - ch.now)
/** With more players than this, computers show them beside the rest rather than above the Start button. */
const FEW_PLAYERS = 5
const beside = computed(() => ch.view !== 'created' && ch.players.length > FEW_PLAYERS)
const finishedText = computed(() => {
  const n = ch.standings.length
  return n ? `${n} ${n === 1 ? 'person has' : 'people have'} finished.` : 'Nobody has finished yet.'
})
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, ui.cardNarrow, ch.view !== 'created' && (beside ? 'lg:max-w-[1160px]' : 'lg:max-w-[860px]')]">
      <ScoringInfo :settings="ch.settings" family wide />
      <template v-if="ch.view === 'created'">
        <h1 :class="ui.title">Challenge ready!</h1>
        <p v-if="ch.name" class="text-center text-[1.3rem] font-bold wrap-anywhere">{{ ch.name }}</p>
        <p :class="[ui.muted, 'text-center']">
          <template v-if="ch.listed">It's listed for everyone on the Challenge tab. </template>
          Send this code or link to the family. It closes in {{ closesIn }}.
        </p>
        <ShareBox />
        <button :class="ui.btnPrimary" @click="ch.dismissCreated()">Play it myself</button>
        <button :class="ui.btn" @click="ch.close()">{{ leaveLabel }}</button>
      </template>

      <div v-else :class="['grid min-w-0 gap-[0.9rem] lg:grid-rows-[auto_auto_1fr] lg:gap-x-8', beside ? 'lg:grid-cols-3' : 'lg:grid-cols-2']">
        <div class="grid min-w-0 content-start gap-[0.9rem] lg:col-start-1">
          <h1 :class="[ui.title, ch.name && 'mt-3 wrap-anywhere']">{{ ch.name || 'Challenge' }}</h1>
          <p v-if="ch.creator" :class="[ui.muted, '-mt-2 text-center']">{{ ch.creator }}</p>
          <p :class="[ui.muted, 'text-center']">
            {{ describeSettings(ch.settings) }}
          </p>
          <!-- Only older challenges have penalties or bonuses for places; the rest of the hint is in "How to play" below. -->
          <p v-if="usesPlaces(ch.settings)" :class="[ui.muted, ui.small, 'text-center text-balance']">
            {{ gameHint(ch.settings) }}
          </p>
          <p :class="[ui.muted, ui.small, 'text-center text-balance']">
            Closes in {{ closesIn }} ·
            {{ finishedText }}
            You'll see everyone's scores once you finish.
          </p>
          <p v-if="tight && !ch.myResult" :class="ui.note">
            A full game can take up to {{ formatHours((ch.settings.rounds * ch.settings.timeLimit) / 60) }}, and it ends at midnight. One you don't finish by then doesn't count.
          </p>
          <p v-if="ch.myResult" :class="ui.note">
            You're partway through: {{ ch.myRounds.length }} of {{ ch.settings.rounds }} rounds played.
          </p>
        </div>
        <!-- On computers "How to play" goes beside the rest, and a long list of players between the two, so Start shows without scrolling. -->
        <GameBasics
          :settings="ch.settings"
          :track="ch.isDaily ? trackOfCode(ch.code) : ''"
          together
          :class="['content-start lg:row-span-3 lg:row-start-1 lg:mt-5', beside ? 'lg:col-start-3' : 'lg:col-start-2']"
        />
        <div v-if="ch.players.length" :class="[ui.box, 'content-start', beside ? 'lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:mt-5' : 'lg:col-start-1']">
          <p :class="[ui.small, 'font-semibold']">Who's playing</p>
          <ul class="grid gap-1">
            <li v-for="p in ch.players" :key="p.id" class="flex items-center justify-between gap-2 text-[0.9rem]">
              <PlayerBadge :name="p.name" :photo-u-r-l="p.photoURL" />
              <span :class="[ui.muted, ui.small]">{{ p.finished ? 'finished' : 'playing' }}</span>
            </li>
          </ul>
        </div>
        <div class="grid min-w-0 content-start gap-[0.9rem] lg:col-start-1">
          <AccountBar />
          <CapNotice />
          <button :class="ui.btnPrimary" :disabled="!!ch.busy || !ch.uid || capBlocks()" @click="ch.start()">
            {{ ch.myResult ? 'Carry on' : 'Start' }}
          </button>
          <button :class="ui.btn" @click="ch.close()">{{ leaveLabel }}</button>
          <details :class="ui.small">
            <summary class="cursor-pointer">Share this challenge</summary>
            <ShareBox />
          </details>
        </div>
      </div>
      <UnlistedNote />
      <p v-if="ch.error" role="alert" :class="ui.cardError">{{ ch.error }}</p>
    </div>
  </main>
</template>
