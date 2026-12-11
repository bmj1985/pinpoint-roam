<script setup>
import { computed, reactive } from 'vue'
import { useChallengeStore, CODE_LENGTH, MAX_WINDOW_HOURS, normaliseCode } from '../../stores/challenge'
import { REGIONS } from '../../lib/regions'

const ch = useChallengeStore()
const form = reactive({ code: '', region: 'world', rounds: 5, timeLimit: 120, window: 24, customHours: 48 })
const codeReady = computed(() => normaliseCode(form.code).length === CODE_LENGTH)

function create() {
  ch.create({
    region: form.region,
    rounds: Number(form.rounds),
    timeLimit: Number(form.timeLimit),
    windowHours: form.window === 'custom' ? Number(form.customHours) : Number(form.window),
  })
}
</script>

<template>
  <p v-if="!ch.firebaseConfigured" class="note">
    Family challenges aren't set up yet. They need the Firebase settings in <code>.env.local</code>
    (see <code>.env.example</code>) and a restart of the dev server. Single player still works.
  </p>
  <template v-else>
    <p class="muted small">
      Everyone plays the same places on their own time. Scores stay hidden until you finish.
    </p>

    <fieldset class="online-box">
      <legend>Got a code?</legend>
      <div class="join-row">
        <input
          v-model="form.code"
          class="code-input"
          placeholder="CODE"
          :maxlength="CODE_LENGTH"
          autocapitalize="characters"
          @keyup.enter="codeReady && ch.open(form.code)"
        />
        <button class="btn primary" :disabled="!!ch.busy || !codeReady" @click="ch.open(form.code)">Open</button>
      </div>
    </fieldset>

    <fieldset class="online-box">
      <legend>Or start a new challenge</legend>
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
      <label>
        Open for
        <select v-model="form.window">
          <option v-for="h in [1, 3, 6, 12, 24]" :key="h" :value="h">{{ h }} {{ h === 1 ? 'hour' : 'hours' }}</option>
          <option value="custom">Custom…</option>
        </select>
      </label>
      <label v-if="form.window === 'custom'">
        Hours (1 to {{ MAX_WINDOW_HOURS }})
        <input v-model="form.customHours" type="number" min="1" :max="MAX_WINDOW_HOURS" />
      </label>
      <button class="btn" :disabled="!!ch.busy" @click="create">Create challenge</button>
    </fieldset>

    <p v-if="ch.error" class="error-text">{{ ch.error }}</p>
  </template>
</template>
