<script setup>
import { reactive, ref, watch } from "vue";
import { useGameStore } from "../stores/game";
import { useChallengeStore } from "../stores/challenge";
import { REGIONS } from "../lib/regions";
import ChallengeMenu from "./challenge/ChallengeMenu.vue";

const game = useGameStore();
const form = reactive({ ...game.settings });
const mode = ref("single");

// If a shared challenge link fails to open, show the reason on the challenge tab.
const challenge = useChallengeStore();
watch(
  () => challenge.error,
  (msg) => {
    if (msg) mode.value = "family";
  },
  { immediate: true },
);

function play() {
  game.startGame({
    ...form,
    rounds: Number(form.rounds),
    timeLimit: Number(form.timeLimit),
  });
}
</script>

<template>
  <main class="start">
    <div class="card">
      <h1>luke is the no0b of all nuuuubs</h1>
      <p class="muted">
        You'll be dropped somewhere on Earth. Look around, then pin where you
        think you are.
      </p>

      <div class="mode-tabs" role="tablist">
        <button
          role="tab"
          :aria-selected="mode === 'single'"
          :class="{ on: mode === 'single' }"
          @click="mode = 'single'"
        >
          Single player
        </button>
        <button
          role="tab"
          :aria-selected="mode === 'family'"
          :class="{ on: mode === 'family' }"
          @click="mode = 'family'"
        >
          Family challenge
        </button>
      </div>

      <ChallengeMenu v-if="mode === 'family'" />
      <template v-else>
        <label>
          Player name
          <input v-model="form.player" placeholder="Optional" maxlength="20" />
        </label>
        <label>
          Region
          <select v-model="form.region">
            <option v-for="(r, key) in REGIONS" :key="key" :value="key">
              {{ r.label }}
            </option>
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

        <button class="btn primary" :disabled="game.loading" @click="play">
          Start game
        </button>
        <p v-if="game.error" class="error-text">{{ game.error }}</p>
      </template>
    </div>
  </main>
</template>
