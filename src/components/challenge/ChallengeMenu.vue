<script setup>
import { computed, nextTick, onUnmounted, reactive, ref, watch } from "vue";
import {
  useChallengeStore,
  CODE_LENGTH,
  MAX_WINDOW_HOURS,
  normaliseCode,
} from "../../stores/challenge";
import { REGIONS } from "../../lib/regions";
import { gameHint, newScoring } from "../../lib/geo";
import {
  challengeWindows,
  formatHours,
  formLimit,
  MOVE,
  MOVEMENTS,
  speedCounts,
  useUsualTimeLimit,
} from "../../lib/movement";
import TimeLimitField from "../TimeLimitField.vue";
import { ui } from "../../lib/ui";
import { NAME_LENGTH } from "../../lib/openChallenges";
import { currentUser } from "../../lib/firebase";
import AccountBar from "../account/AccountBar.vue";
import ScoringField from "../ScoringField.vue";
import OpenChallenges from "./OpenChallenges.vue";
import DailyCard from "./DailyCard.vue";
import { deferred } from "../../lib/deferred";
import UnlistedNote from "./UnlistedNote.vue";
import { keepDraft, takeDraft } from "../../lib/newVersion";
import { PAST, push } from "../../lib/route";

// Comes with the later screens: it shows once yesterday's boards have loaded, well after the card.
const YesterdayTop = deferred("YesterdayTop");
const ch = useChallengeStore();
const form = reactive({
  code: ch.pendingCode,
  name: "",
  listed: false,
  region: "world",
  movement: MOVE,
  rounds: 5,
  noLimit: false,
  seconds: 300,
  speed: false,
  window: 24,
  customDays: 2,
});
// What was filled in before the page reloaded for a new version, unless that has dropped the choice.
const draft = takeDraft("challenge");
if (draft && draft.form.region in REGIONS && draft.form.movement in MOVEMENTS)
  Object.assign(form, draft.form, ch.pendingCode && { code: ch.pendingCode });
/** Custom lengths, in days. One day is already the 24 hours choice. */
const CUSTOM_DAYS = Array.from(
  { length: MAX_WINDOW_HOURS / 24 - 1 },
  (_, i) => i + 2,
);
useUsualTimeLimit(form);
/** The form as challenge settings, with the time limit in seconds. */
const settings = computed(() => ({
  region: form.region,
  movement: form.movement,
  rounds: Number(form.rounds),
  timeLimit: formLimit(form),
  speed: form.speed,
}));
/** Only the "Open for" times long enough to play every round; a choice that becomes too short moves up to the shortest that fits. */
const windows = computed(() =>
  challengeWindows(settings.value.rounds, settings.value.timeLimit),
);
watch(windows, (fits) => {
  if (form.window !== "custom" && !fits.includes(Number(form.window)))
    form.window = fits[0] ?? "custom";
});
defineExpose({ settings }); // the start card's scoring info follows these settings
/** The shortest a challenge can be open, in minutes: one person playing every round at the full limit. */
const minimumOpen = computed(
  () => (settings.value.rounds * settings.value.timeLimit) / 60,
);
const invited = computed(() => !currentUser.value && ch.pendingCode && ch.error);
const codeReady = computed(
  () => normaliseCode(form.code).length === CODE_LENGTH,
);

/** On computers the lists of open challenges give up this much height to yesterday's top 3, when it shows, so the card still fits the window (see OpenChallenges.vue). */
const TOP_ROOM = "lg:has-[[data-top]]:[--below:5.75rem]";
/** The new challenge form is closed until asked for; its choices stay in `form` either way. */
const creating = ref(Boolean(draft?.creating));
onUnmounted(keepDraft("challenge", () => ({ form: { ...form }, creating: creating.value })));
const newForm = ref(null);
async function toggleForm() {
  creating.value = !creating.value;
  if (!creating.value) return;
  await nextTick();
  // The button is near the bottom of the screen, so the form would open out of sight.
  newForm.value?.scrollIntoView({ block: "nearest" });
}

// Finds the places while the rest of the form is being filled in, so Create doesn't have to wait for them.
watch(
  () => [creating.value, form.region, form.movement, settings.value.rounds],
  () => creating.value && ch.prepare(settings.value),
);

function create() {
  ch.create({
    name: form.name,
    listed: form.listed,
    region: form.region,
    movement: form.movement,
    rounds: settings.value.rounds,
    timeLimit: settings.value.timeLimit,
    speed: speedCounts(settings.value),
    windowHours:
      form.window === "custom"
        ? Number(form.customDays) * 24
        : Number(form.window),
  });
}
</script>

<template>
  <p v-if="!ch.firebaseConfigured" :class="ui.note">
    Challenges aren't set up yet. They need the Firebase settings in
    <code>.env.local</code> (see <code>.env.example</code>) and a restart of the
    dev server. Single player still works.
  </p>
  <template v-else>
    <!-- Left out on computers, where the card needs the room for yesterday's top 3 to fit a laptop's window. "How to play" says it too. -->
    <p :class="[ui.muted, ui.small, 'text-center lg:hidden']">
      Everyone plays the same places on their own time. Scores stay hidden until
      you finish.
    </p>
    <!-- A shared link opened before signing in: ch.error says which challenge is waiting. -->
    <div v-if="invited" role="status" :class="[ui.note, 'text-center']">
      <p class="font-bold">You're invited to a challenge</p>
      <p :class="ui.small">{{ ch.error }}</p>
    </div>
    <AccountBar />
    <UnlistedNote />
  </template>
  <!-- On computers: the daily takes the whole left column, the rest is on the right, with your challenges and everyone's side by side, and the new challenge form goes below. -->
  <div
    v-if="ch.firebaseConfigured && currentUser"
    :class="[ui.columns, 'xl:grid-cols-[1fr_2fr] lg:has-[[data-everyone]]:grid-cols-[1fr_2fr]', TOP_ROOM]"
  >
    <DailyCard :key="`daily-${currentUser.uid}`" />
    <!-- After the dailies on a phone. On computers it's a strip across the card, under both columns. -->
    <YesterdayTop :key="`top-${currentUser.uid}`" data-top class="lg:order-1 lg:col-span-full" />
    <div class="grid min-w-0 content-start gap-[0.9rem] lg:grid-cols-[auto_1fr]">
      <div class="grid min-w-0 gap-[0.9rem] lg:col-span-full lg:auto-cols-fr lg:grid-flow-col">
        <OpenChallenges :key="currentUser.uid" />
        <OpenChallenges :key="`everyone-${currentUser.uid}`" everyone data-everyone />
      </div>
      <button :class="[ui.btn, 'lg:order-1']" @click="push(PAST)">Past challenges</button>

      <fieldset :class="[ui.box, 'lg:col-span-full']">
        <legend :class="ui.legend">Got a code?</legend>
        <div :class="ui.joinRow">
          <input
            v-model="form.code"
            :class="[ui.input, ui.codeInput]"
            placeholder="CODE"
            aria-label="Challenge code"
            :maxlength="CODE_LENGTH"
            autocapitalize="characters"
            @keyup.enter="codeReady && ch.open(form.code)"
          />
          <button
            :class="[ui.btnPrimary, 'flex-none']"
            :disabled="!!ch.busy || !codeReady"
            @click="ch.open(form.code)"
          >
            Open
          </button>
        </div>
      </fieldset>

      <button
        type="button"
        :class="[
          creating ? ui.btn : ui.btnPrimary,
          'flex items-center justify-center gap-2 lg:order-1',
        ]"
        :aria-expanded="creating"
        aria-controls="new-challenge"
        @click="toggleForm"
      >
        Create a new challenge
        <svg
          :class="['size-4', creating && 'rotate-180']"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 9l7 7 7-7" />
        </svg>
      </button>
    </div>
    <fieldset
      v-if="creating"
      id="new-challenge"
      ref="newForm"
      :class="[ui.box, 'scroll-mt-16 items-start sm:grid-cols-2 lg:order-2 lg:col-span-full lg:grid-cols-4']"
      aria-label="New challenge settings"
    >
      <label :class="[ui.label, 'sm:col-span-2']">
        <span
          >Name <span :class="[ui.muted, 'font-normal']">(optional)</span></span
        >
        <input
          v-model="form.name"
          :class="ui.input"
          placeholder="e.g. Luke is the n00b of all nubs"
          :maxlength="NAME_LENGTH"
          autocomplete="off"
        />
      </label>
      <label :class="ui.label">
        Region
        <select v-model="form.region" :class="ui.input">
          <option v-for="(r, key) in REGIONS" :key="key" :value="key">
            {{ r.label }}
          </option>
        </select>
      </label>
      <label :class="ui.label">
        Movement
        <select v-model="form.movement" :class="ui.input">
          <option v-for="(label, key) in MOVEMENTS" :key="key" :value="key">
            {{ label }}
          </option>
        </select>
      </label>
      <label :class="ui.label">
        Rounds
        <select v-model="form.rounds" :class="ui.input">
          <option v-for="n in [3, 5, 10]" :key="n" :value="n">{{ n }}</option>
        </select>
      </label>
      <label :class="ui.label">
        Open for
        <select v-model="form.window" :class="ui.input">
          <option v-for="h in windows" :key="h" :value="h">
            {{ h }} {{ h === 1 ? "hour" : "hours" }}
          </option>
          <option value="custom">Custom…</option>
        </select>
      </label>
      <label v-if="form.window === 'custom'" :class="ui.label">
        Days
        <select v-model="form.customDays" :class="ui.input">
          <option v-for="d in CUSTOM_DAYS" :key="d" :value="d">
            {{ d }} days
          </option>
        </select>
      </label>
      <TimeLimitField
        v-model:no-limit="form.noLimit"
        v-model:seconds="form.seconds"
        :rounds="form.rounds"
        class="sm:col-span-2 lg:col-start-3 lg:row-span-2 lg:row-start-2"
      />
      <ScoringField v-if="settings.timeLimit" v-model="form.speed" />
      <label
        class="flex items-center gap-1.5 font-semibold sm:col-span-2 lg:col-span-1 lg:col-start-1"
      >
        <input
          v-model="form.listed"
          type="checkbox"
          class="size-4 accent-brand"
        />
        List it for everyone
      </label>
      <p v-if="minimumOpen > 60" :class="[ui.muted, ui.small, 'sm:col-span-2 lg:self-center']">
        Open for at least {{ formatHours(minimumOpen) }}, so everyone can play
        every round.
      </p>
      <p :class="[ui.muted, ui.small, 'sm:col-span-2 lg:self-center', minimumOpen > 60 ? 'lg:col-span-4' : 'lg:col-span-3']">
        {{ gameHint({ ...settings, scoring: newScoring(settings) }) }}
        {{
          form.listed
            ? "Anyone signed in can find and join it on the Challenge tab."
            : "Only people you send the link or code to can join."
        }}
        You can change this while it's open.
      </p>
      <button
        :class="[ui.btnPrimary, 'sm:col-span-2 lg:col-span-4']"
        :disabled="!!ch.busy"
        @click="create"
      >
        Create challenge
      </button>
    </fieldset>
  </div>
  <p v-if="ch.firebaseConfigured && ch.error && !invited" role="alert" :class="ui.cardError">
    {{ ch.error }}
  </p>
</template>
