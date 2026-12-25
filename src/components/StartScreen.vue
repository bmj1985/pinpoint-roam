<script setup>
import { computed, onUnmounted, reactive, ref, watch } from "vue";
import { useGameStore } from "../stores/game";
import { REGIONS } from "../lib/regions";
import ScoringInfo from "./ScoringInfo.vue";
import HowToPlay from "./HowToPlay.vue";
import { deferred } from "../lib/deferred";
import { firebaseConfigured } from "../lib/firebase";
import ScoringField from "./ScoringField.vue";
import ChallengeMenu from "./challenge/ChallengeMenu.vue";
import { gameHint, newScoring } from "../lib/geo";
import { formLimit, MOVEMENTS, speedCounts, useUsualTimeLimit } from "../lib/movement";
import TimeLimitField from "./TimeLimitField.vue";
import { CHALLENGES, homeTab, push, replace, SETTINGS, SINGLE } from "../lib/route";
import { switchTab } from "../lib/keys";
import { ui } from "../lib/ui";
import { keepDraft } from "../lib/newVersion";
import { warmUp } from "../lib/warmUp";
import { authReady, currentUser } from "../lib/firebase";
import SoloDailyCard from "./SoloDailyCard.vue";
import PausedGames from "./PausedGames.vue";
import CapNotice from "./CapNotice.vue";
import TestSiteNote from "./TestSiteNote.vue";
import { capBlocks } from "../lib/capState";

const game = useGameStore();
const { timeLimit: lastLimit, ...lastSettings } = game.settings;
const form = reactive({ ...lastSettings, noLimit: !lastLimit, seconds: lastLimit || 300 });
/** The form as game settings, with the time limit in seconds. */
const settings = computed(() => {
  const { noLimit, seconds, ...rest } = form;
  return { ...rest, rounds: Number(form.rounds), timeLimit: formLimit(form) };
});
useUsualTimeLimit(form);
onUnmounted(keepDraft("single", () => settings.value));
// The address decides the tab. A challenge that hasn't opened shows why on the Challenge tab.
const mode = homeTab;
/** Signed out, the Challenge tab is only a sign-in button, which needs no columns. */
const columns = computed(() => mode.value === "single" || currentUser.value || !authReady.value);
/** The copy of the game for trying out changes, on a database of its own. */
const testSite = import.meta.env.MODE === "test-site";
const menu = ref(null); // the family tab, which has its own settings form
// Comes with the later screens: it shows once yesterday's boards have loaded, well after the card.
const YesterdayTop = deferred("YesterdayTop");
/** With the bar of yesterday's winners above the card, the card keeps the middle of what's left, and the lists of open challenges give up the bar's height (see OpenChallenges.vue). */
const BAR_ROOM = "has-[[data-winners]]:grid-rows-[auto_1fr] has-[[data-winners]]:[--below:2rem]";

// Looks for the first place while the settings are still on screen, so Start doesn't have to wait for it.
watch(
  () => [mode.value, form.region, form.movement],
  () => {
    if (mode.value !== "single") return;
    game.prepare(form);
    warmUp(form);
  },
  { immediate: true },
);

function play() {
  game.startGame({ ...settings.value, speed: speedCounts(settings.value) });
}
</script>

<template>
  <main :class="[ui.screen, BAR_ROOM]">
    <YesterdayTop v-if="firebaseConfigured && currentUser" :key="currentUser.uid" data-winners />
    <div :class="[ui.card, mode === 'family' ? ui.cardWide : ui.cardNarrow, columns && ui.cardColumns]">
      <ScoringInfo :settings="(mode === 'family' && menu?.settings) || settings" choose :wide="!!columns" :family="mode === 'family'" />
      <button type="button" :class="ui.settingsBtn" aria-label="Settings" title="Settings" @click="push(SETTINGS)">
        <!-- Drawn, as the ⚙ character is small and off-centre on iPhones. -->
        <svg class="size-7" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round" fill-rule="evenodd" aria-hidden="true">
          <path d="M10.16 4.63L10.31 1.33L13.69 1.33L13.84 4.63L15.91 5.49L18.35 3.26L20.74 5.65L18.51 8.09L19.37 10.16L22.67 10.31L22.67 13.69L19.37 13.84L18.51 15.91L20.74 18.35L18.35 20.74L15.91 18.51L13.84 19.37L13.69 22.67L10.31 22.67L10.16 19.37L8.09 18.51L5.65 20.74L3.26 18.35L5.49 15.91L4.63 13.84L1.33 13.69L1.33 10.31L4.63 10.16L5.49 8.09L3.26 5.65L5.65 3.26L8.09 5.49ZM12 8.4a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0-7.2Z" />
        </svg>
      </button>
      <h1 :class="ui.title">luke is n00b</h1>
      <h2 class="-mt-2 text-center text-lg font-medium text-balance compact:text-[0.95rem] text-brand">
        A geolocation game for family and friends
      </h2>
      <p :class="[ui.muted, 'text-center text-balance compact:text-[0.9rem]']">
        You'll be dropped somewhere on Earth. Look around, then pin where you
        think you are. <HowToPlay />
      </p>
      <TestSiteNote v-if="testSite" />

      <div :class="ui.tabs" role="tablist" @keydown="switchTab">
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
      <div v-else :class="ui.columns">
        <div class="grid min-w-0 gap-[0.9rem] lg:flex lg:flex-col">
          <SoloDailyCard class="lg:grow" />
          <PausedGames />
        </div>
        <div class="grid min-w-0 content-start gap-[0.9rem] lg:grid-cols-2">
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
          <label :class="[ui.label, 'lg:col-span-2']">
            Rounds
            <select :class="ui.input" v-model="form.rounds">
              <option v-for="n in [3, 5, 10]" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <TimeLimitField v-model:no-limit="form.noLimit" v-model:seconds="form.seconds" :rounds="form.rounds" class="lg:col-span-2" />
          <ScoringField v-if="settings.timeLimit" v-model="form.speed" class="lg:col-span-2" />
          <p :class="[ui.muted, ui.small, 'lg:col-span-2']">{{ gameHint({ ...settings, scoring: newScoring(settings) }) }}</p>

          <button :class="[ui.btnPrimary, 'lg:col-span-2']" :disabled="game.loading || capBlocks()" @click="play">
            Start game
          </button>
          <p v-if="game.error" role="alert" :class="[ui.cardError, 'lg:col-span-2']">{{ game.error }}</p>
        </div>
      </div>
    </div>
  </main>
</template>
