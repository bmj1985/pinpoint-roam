<script setup>
import { reactive, ref, watch } from "vue";
import { useGameStore } from "../stores/game";
import { useChallengeStore } from "../stores/challenge";
import { REGIONS } from "../lib/regions";
import ScoringInfo from "./ScoringInfo.vue";
import ScoringField from "./ScoringField.vue";
import ChallengeMenu from "./challenge/ChallengeMenu.vue";
import { gameHint, SCORING_VERSION } from "../lib/geo";
import { MOVEMENTS, speedCounts, TIME_LIMITS, useUsualTimeLimit } from "../lib/movement";
import { ui } from "../lib/ui";

const game = useGameStore();
const form = reactive({ ...game.settings });
useUsualTimeLimit(form);
const mode = ref("single");
const menu = ref(null); // the family tab, which has its own settings form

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
    speed: speedCounts(form),
  });
}
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, mode === 'family' ? ui.cardWide : ui.cardNarrow]">
      <ScoringInfo :settings="(mode === 'family' && menu?.form) || form" choose :family="mode === 'family'" />
      <h1 :class="ui.title">luke is n00b</h1>
      <h2 class="-mt-2 text-center text-lg font-medium text-brand">
        A geolocation game for family and friends
      </h2>
      <p :class="[ui.muted, ui.para]">
        You'll be dropped somewhere on Earth. Look around, then pin where you
        think you are.
      </p>

      <div :class="ui.tabs" role="tablist">
        <button
          role="tab"
          :aria-selected="mode === 'single'"
          :class="[ui.tab, mode === 'single' && ui.tabOn]"
          @click="mode = 'single'"
        >
          Single player
        </button>
        <button
          role="tab"
          :aria-selected="mode === 'family'"
          :class="[ui.tab, mode === 'family' && ui.tabOn]"
          @click="mode = 'family'"
        >
          Challenge
        </button>
      </div>

      <ChallengeMenu v-if="mode === 'family'" ref="menu" />
      <template v-else>
        <label :class="ui.label">
          Region
          <select :class="ui.input" v-model="form.region">
            <option v-for="(r, key) in REGIONS" :key="key" :value="key">
              {{ r.label }}
            </option>
          </select>
        </label>
        <label :class="ui.label">
          Movement
          <select :class="ui.input" v-model="form.movement">
            <option v-for="(label, key) in MOVEMENTS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
        <label :class="ui.label">
          Rounds
          <select :class="ui.input" v-model="form.rounds">
            <option v-for="n in [3, 5, 10]" :key="n" :value="n">{{ n }}</option>
          </select>
        </label>
        <label :class="ui.label">
          Time per round
          <select :class="ui.input" v-model="form.timeLimit">
            <option v-for="t in TIME_LIMITS" :key="t.seconds" :value="t.seconds">
              {{ t.label }}
            </option>
          </select>
        </label>
        <ScoringField v-if="Number(form.timeLimit)" v-model="form.speed" />
        <p :class="[ui.muted, ui.small]">{{ gameHint({ ...form, scoring: SCORING_VERSION }) }}</p>

        <button :class="ui.btnPrimary" :disabled="game.loading" @click="play">
          Start game
        </button>
        <p v-if="game.error" :class="ui.errorText">{{ game.error }}</p>
      </template>
    </div>
  </main>
</template>
