<script setup>
import { reactive } from 'vue'
import { useGameStore } from '../stores/game'
import { REGIONS } from '../lib/regions'

const game = useGameStore()
const form = reactive({ ...game.settings })

function play() {
  game.startGame({ ...form, rounds: Number(form.rounds), timeLimit: Number(form.timeLimit) })
}
</script>

<template>
  <main class="start">
    <div class="card">
      <h1>📍 Pinpoint Roam</h1>
      <p class="muted">You'll be dropped somewhere on Earth. Look around, then pin where you think you are.</p>

      <label>
        Player name
        <input v-model="form.player" placeholder="Optional" maxlength="20" />
      </label>
      <label>
        Region
        <select v-model="form.region">
          <option v-for="(r, key) in REGIONS" :key="key" :value="key">{{ r.label }}</option>
        </select>
      </label>
      <label>
        Rounds
        <select v-model="form.rounds">
          <option v-for="n in [3, 5, 10]" :key="n" :value="n">{{ n }}</option>
        </select>
      </label>
      <label>
        Time per round
        <select v-model="form.timeLimit">
          <option :value="0">No limit</option>
          <option :value="60">1 minute</option>
          <option :value="120">2 minutes</option>
          <option :value="300">5 minutes</option>
        </select>
      </label>

      <button class="btn primary" :disabled="game.loading" @click="play">Start game</button>
      <p v-if="game.error" class="error-text">{{ game.error }}</p>
    </div>
  </main>
</template>
