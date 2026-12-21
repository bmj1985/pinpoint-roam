<script setup>
import { ref } from 'vue'
import { capBlocks } from '../lib/capState'
import { roundClock } from '../lib/movement'
import { describeSettings } from '../lib/openChallenges'
import { deleteGame, pausedGames } from '../lib/savedGames'
import { useGameStore } from '../stores/game'
import { ui } from '../lib/ui'

/** The single player games you exited, waiting in this browser with their clocks stopped. */
const game = useGameStore()
const games = ref(pausedGames())

/** How far a game got, e.g. "Round 2 of 5 · 4,321 points · 3:20 left". */
function progress({ phase, settings, rounds, pausedAfter }) {
  const points = `${rounds.reduce((sum, r) => sum + (r.score ?? 0), 0).toLocaleString()} points`
  if (phase === 'result') return `${rounds.length} of ${settings.rounds} rounds played · ${points}`
  const clock = roundClock(settings, pausedAfter / 1000)
  return [`Round ${rounds.length} of ${settings.rounds}`, points, clock && (clock.freeLook ? 'free look' : `${clock.text} left`)].filter(Boolean).join(' · ')
}
function carryOn(code) {
  if (!game.resumeGame(code)) games.value = pausedGames() // finished or deleted in another tab
}
function remove(code) {
  if (!window.confirm("Delete this game? It can't be brought back.")) return
  deleteGame(code)
  games.value = pausedGames()
}
</script>

<template>
  <fieldset v-if="games.length" :class="ui.box">
    <legend :class="ui.legend">Paused games</legend>
    <ul class="-my-2 max-h-60 divide-y divide-[#e5e0cf] overflow-y-auto">
      <li v-for="g in games" :key="g.code" class="flex items-center justify-between gap-3 py-2">
        <div class="min-w-0" :class="ui.small">
          <p class="font-semibold">{{ describeSettings(g.settings) }}</p>
          <p>{{ progress(g) }}</p>
          <button type="button" :class="[ui.muted, 'py-1 underline']" @click="remove(g.code)">Delete</button>
        </div>
        <button
          type="button"
          class="flex-none rounded-full border-2 border-brand bg-brand px-3 py-1 text-[0.9rem] font-semibold text-white disabled:opacity-55"
          :disabled="game.loading || capBlocks()"
          @click="carryOn(g.code)"
        >
          Carry on
        </button>
      </li>
    </ul>
  </fieldset>
</template>
