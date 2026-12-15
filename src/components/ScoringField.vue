<script setup>
import { SCORING_CHOICES } from '../lib/movement'
import { ui } from '../lib/ui'

/** The "Scoring" setting, for games with a time limit: whether a slower guess scores less. */
const speed = defineModel({ type: Boolean, required: true })
</script>

<template>
  <label :class="ui.label">
    Scoring
    <select v-model="speed" :class="ui.input">
      <option v-for="[value, label] in SCORING_CHOICES" :key="label" :value="value">{{ label }}</option>
    </select>
  </label>
</template>
