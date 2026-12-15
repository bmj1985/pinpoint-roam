<script setup>
import { computed } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { REGIONS } from '../../lib/regions'
import { formatCountdown } from '../../lib/time'
import ScoringInfo from '../ScoringInfo.vue'
import ShareBox from './ShareBox.vue'
import { hasBonuses } from '../../lib/geo'
import { bonusHint, MOVEMENTS, NO_MOVE, NO_MOVE_HINT } from '../../lib/movement'
import { ui } from '../../lib/ui'
import AccountBar from '../account/AccountBar.vue'
import PlayerBadge from '../account/PlayerBadge.vue'

const ch = useChallengeStore()
const closesIn = computed(() => formatCountdown(ch.closesAt - ch.now))
const finishedCount = computed(() => ch.standings.length)
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, ui.cardNarrow]">
      <ScoringInfo :settings="ch.settings" family />
      <template v-if="ch.view === 'created'">
        <h1 :class="ui.title">Challenge ready!</h1>
        <p :class="[ui.muted, ui.para]">Send this code or link to the family. It closes in {{ closesIn }}.</p>
        <ShareBox />
        <button :class="ui.btnPrimary" @click="ch.dismissCreated()">Play it myself</button>
        <button :class="ui.btn" @click="ch.close()">Back to menu</button>
      </template>

      <template v-else>
        <h1 :class="ui.title">Family challenge</h1>
        <p :class="[ui.muted, ui.para]">
          {{ REGIONS[ch.settings.region]?.label ?? ch.settings.region }} ·
          {{ MOVEMENTS[ch.settings.movement] }} ·
          {{ ch.settings.rounds }} rounds ·
          {{ ch.settings.timeLimit ? `${ch.settings.timeLimit / 60} min per round` : 'no time limit' }}
        </p>
        <p v-if="ch.settings.movement === NO_MOVE" :class="[ui.muted, ui.small, ui.para]">
          {{ NO_MOVE_HINT }} {{ hasBonuses(ch.settings) ? bonusHint(ch.settings.region) : '' }}
        </p>
        <p :class="[ui.muted, ui.small, ui.para]">
          Closes in {{ closesIn }} ·
          {{ finishedCount }} {{ finishedCount === 1 ? 'person has' : 'people have' }} finished.
          You'll see everyone's scores once you finish.
        </p>
        <p v-if="ch.myResult" :class="ui.note">
          You're partway through: {{ ch.myRounds.length }} of {{ ch.settings.rounds }} rounds played.
        </p>
        <div v-if="ch.players.length" :class="ui.box">
          <p :class="[ui.small, 'font-semibold']">Who's playing</p>
          <ul class="grid gap-1">
            <li v-for="p in ch.players" :key="p.id" class="flex items-center justify-between gap-2 text-[0.9rem]">
              <PlayerBadge :name="p.name" :photo-u-r-l="p.photoURL" />
              <span :class="[ui.muted, ui.small]">{{ p.finished ? 'finished' : 'playing' }}</span>
            </li>
          </ul>
        </div>
        <AccountBar />
        <button :class="ui.btnPrimary" :disabled="!!ch.busy || !ch.uid" @click="ch.start()">
          {{ ch.myResult ? 'Carry on' : 'Start' }}
        </button>
        <button :class="ui.btn" @click="ch.close()">Back to menu</button>
        <details :class="ui.small">
          <summary class="cursor-pointer">Share this challenge</summary>
          <ShareBox />
        </details>
      </template>
      <p v-if="ch.error" :class="ui.errorText">{{ ch.error }}</p>
    </div>
  </main>
</template>
