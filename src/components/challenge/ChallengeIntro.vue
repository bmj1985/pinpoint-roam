<script setup>
import { computed, ref } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { REGIONS } from '../../lib/regions'
import { formatCountdown } from '../../lib/time'
import ShareBox from './ShareBox.vue'
import { ui } from '../../lib/ui'

const ch = useChallengeStore()
const name = ref(ch.myResult?.name ?? ch.savedName)
const closesIn = computed(() => formatCountdown(ch.closesAt - ch.now))
const finishedCount = computed(() => ch.standings.length)
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, ui.cardNarrow]">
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
          {{ ch.settings.rounds }} rounds ·
          {{ ch.settings.timeLimit ? `${ch.settings.timeLimit / 60} min per round` : 'no time limit' }}
        </p>
        <p :class="[ui.muted, ui.small, ui.para]">
          Closes in {{ closesIn }} ·
          {{ finishedCount }} {{ finishedCount === 1 ? 'person has' : 'people have' }} finished.
          You'll see everyone's scores once you finish.
        </p>
        <p v-if="ch.myResult" :class="ui.note">
          You're partway through: {{ ch.myRounds.length }} of {{ ch.settings.rounds }} rounds played.
        </p>
        <label :class="ui.label">
          Your name
          <input
            v-model="name"
            :class="ui.input"
            placeholder="Shown on the leaderboard"
            maxlength="20"
            @keyup.enter="ch.start(name)"
          />
        </label>
        <button :class="ui.btnPrimary" :disabled="!!ch.busy || !name.trim()" @click="ch.start(name)">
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
