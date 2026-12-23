<script setup>
import { describeLimit } from '../lib/movement'

/** Hides the round until its clock starts, while Street View and the map load behind it. */
defineProps({
  /** Seconds until the round starts. */
  left: { type: Number, required: true },
  timeLimit: { type: Number, required: true },
})
</script>

<template>
  <div class="absolute inset-0 z-30 grid place-content-center gap-2 bg-paper text-center" data-testid="countdown">
    <p class="text-[1.2rem] font-bold">Get ready</p>
    <p class="text-[6rem] leading-none font-extrabold text-brand tabular-nums">{{ left }}</p>
    <p>You'll have {{ describeLimit(timeLimit) }}.</p>
  </div>
</template>
