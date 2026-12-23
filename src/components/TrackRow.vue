<script setup>
import { computed } from 'vue'
import { speedCounts } from '../lib/movement'
import { TRACKS } from '../lib/daily'
import { ui } from '../lib/ui'

/** One daily track in a list: its settings, whatever the card adds (the slot), and its button. */
const props = defineProps({
  track: { type: String, required: true },
  settings: { type: Object, required: true },
  /** What the button says, or '' for no button. */
  action: { type: String, default: '' },
  /** Already played: the button isn't what to do next, so it stands out less. */
  done: Boolean,
  disabled: Boolean,
})
defineEmits(['go'])
const { icon, name } = TRACKS[props.track]
const about = computed(() => {
  const { rounds, timeLimit } = props.settings
  return timeLimit ? `${rounds} rounds × ${timeLimit / 60} min` : `${rounds} rounds, no time limit`
})
</script>

<template>
  <li role="group" :aria-label="name" class="flex items-center gap-3 border-t border-[#e5e0cf] py-3 text-left low:py-2">
    <span class="w-9 flex-none text-center text-[1.7rem] leading-none" aria-hidden="true">{{ icon }}</span>
    <div :class="['min-w-0 grow', ui.small]">
      <p class="text-[1.05rem] font-bold">{{ name }}</p>
      <p>{{ about }}<template v-if="speedCounts(settings)"> · <span class="whitespace-nowrap">speed counts</span></template></p>
      <slot />
    </div>
    <button
      v-if="action"
      type="button"
      class="flex-none rounded-full border-2 px-3 py-1 text-[0.9rem] font-semibold disabled:opacity-55"
      :class="done ? 'border-ink bg-white' : 'border-brand bg-brand text-white'"
      :disabled="disabled"
      :aria-label="`${action}: ${name}`"
      @click="$emit('go')"
    >{{ action }}</button>
  </li>
</template>
