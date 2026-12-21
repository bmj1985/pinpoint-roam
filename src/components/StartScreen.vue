<script setup>
import { computed, reactive, ref, watch } from "vue";
import { useGameStore } from "../stores/game";
import { REGIONS } from "../lib/regions";
import ScoringInfo from "./ScoringInfo.vue";
import ScoringField from "./ScoringField.vue";
import ChallengeMenu from "./challenge/ChallengeMenu.vue";
import { gameHint, SCORING_VERSION } from "../lib/geo";
import { formLimit, MOVEMENTS, speedCounts, useUsualTimeLimit } from "../lib/movement";
import TimeLimitField from "./TimeLimitField.vue";
import { CHALLENGES, push, replace, route, SETTINGS, SINGLE } from "../lib/route";
import { ui } from "../lib/ui";
import SoloDailyCard from "./SoloDailyCard.vue";
import CapNotice from "./CapNotice.vue";
import { capBlocks } from "../lib/capState";

const game = useGameStore();
const { timeLimit: lastLimit, ...lastSettings } = game.settings;
const form = reactive({ ...lastSettings, noLimit: !lastLimit, minutes: lastLimit ? lastLimit / 60 : 5 });
/** The form as game settings, with the time limit in seconds. */
const settings = computed(() => {
  const { noLimit, minutes, ...rest } = form;
  return { ...rest, rounds: Number(form.rounds), timeLimit: formLimit(form) };
});
useUsualTimeLimit(form);
// The address decides the tab. A challenge that hasn't opened shows why on the Challenge tab.
const mode = computed(() => (["single", "play"].includes(route.value.page) ? "single" : "family"));
const menu = ref(null); // the family tab, which has its own settings form

// Looks for the first place while the settings are still on screen, so Start doesn't have to wait for it.
watch(
  () => [mode.value, form.region, form.movement],
  () => mode.value === "single" && game.prepare(form),
  { immediate: true },
);

function play() {
  game.startGame({ ...settings.value, speed: speedCounts(settings.value) });
}
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, mode === 'family' ? ui.cardWide : ui.cardNarrow]">
      <ScoringInfo :settings="(mode === 'family' && menu?.settings) || settings" choose :family="mode === 'family'" />
      <button type="button" :class="ui.settingsBtn" aria-label="Settings" title="Settings" @click="push(SETTINGS)">
        <span aria-hidden="true">⚙&#xFE0E;</span>
      </button>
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
          :aria-selected="mode === 'family'"
          :class="[ui.tab, mode === 'family' && ui.tabOn]"
          @click="replace(CHALLENGES)"
        >
          Challenge
        </button>
        <button
          role="tab"
          :aria-selected="mode === 'single'"
          :class="[ui.tab, mode === 'single' && ui.tabOn]"
          @click="replace(SINGLE)"
        >
          Single player
        </button>
      </div>

      <CapNotice :key="mode" :can-create="mode === 'family'" />
      <ChallengeMenu v-if="mode === 'family'" ref="menu" />
      <template v-else>
        <SoloDailyCard />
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
        <TimeLimitField v-model:no-limit="form.noLimit" v-model:minutes="form.minutes" :rounds="form.rounds" />
        <ScoringField v-if="settings.timeLimit" v-model="form.speed" />
        <p :class="[ui.muted, ui.small]">{{ gameHint({ ...settings, scoring: SCORING_VERSION }) }}</p>

        <button :class="ui.btnPrimary" :disabled="game.loading || capBlocks()" @click="play">
          Start game
        </button>
        <p v-if="game.error" :class="ui.errorText">{{ game.error }}</p>
      </template>
    </div>
  </main>
</template>
