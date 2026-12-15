<script setup>
import { ui } from '../lib/ui'

/** The "Scoring" setting, for games with a time limit: whether a slower guess scores less. */
const speed = defineModel({ type: Boolean, required: true })
</script>

<template>
  <label :class="ui.label">
    Scoring
    <select v-model="speed" :class="ui.input">
      <option :value="false">Accuracy only</option>
      <option :value="true">Speed counts</option>
    </select>
  </label>
</template>
