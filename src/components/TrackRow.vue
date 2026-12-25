<script setup>
import { speedCounts } from '../lib/movement'
import { TRACKS } from '../lib/daily'
import { roundsAndTime } from '../lib/openChallenges'
import { ui } from '../lib/ui'

/** One of the featured games: its settings, whatever the card adds (the slot), and its button. */
const props = defineProps({
  track: { type: String, required: true },
  settings: { type: Object, required: true },
  /** What the button says, or '' for no button. */
  action: { type: String, default: '' },
  /** Already played: the button isn't what to do next, so it stands out less. */
  done: Boolean,
  disabled: Boolean,
  streak: { type: Number, default: 0 },
})
defineEmits(['go'])
const { icon, name } = TRACKS[props.track]
</script>

<template>
  <li role="group" :aria-label="name" class="flex items-center gap-3 border-t border-[#e5e0cf] py-2 text-left low:py-0.5 first:border-t-0">
    <span class="w-9 flex-none text-center text-[1.7rem] leading-none" aria-hidden="true">{{ icon }}</span>
    <div :class="['min-w-0 grow', ui.small]">
      <p class="text-[1.05rem] font-bold">{{ name }}<span v-if="streak" class="ml-2 text-[0.9rem] font-semibold whitespace-nowrap">🔥 {{ streak }} {{ streak === 1 ? 'day' : 'days' }}</span></p>
      <p>{{ roundsAndTime(settings) }}<template v-if="speedCounts(settings)"> · <span class="whitespace-nowrap">speed counts</span></template></p>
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
