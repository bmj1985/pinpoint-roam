<script setup>
import FeedbackBox from './account/FeedbackBox.vue'
import { ui } from '../lib/ui'
</script>

<!-- Shown only on the test site: see scripts/deploy-test.mjs. -->
<template>
  <div role="note" :class="[ui.note, 'flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center']">
    <p><strong>Test version.</strong> Scores here are separate from the real game.</p>
    <FeedbackBox />
  </div>
</template>
