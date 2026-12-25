<script setup>
import { BASICS, FAIR_PLAY, GAME_TYPES } from '../lib/howToPlay'
import { ui } from '../lib/ui'

/** What the "How to play" window says: how a round goes, the fair play rules, and what each kind of game is. */
</script>

<template>
  <div class="grid min-h-0 gap-4 overflow-y-auto px-6 pb-6 text-[0.95rem] text-pretty lg:grid-cols-2 lg:gap-x-8">
    <div class="grid content-start gap-4">
      <section>
        <h3 class="font-bold">The basics</h3>
        <ol class="mt-1 grid list-decimal gap-1 pl-5">
          <li v-for="line in BASICS" :key="line">{{ line }}</li>
        </ol>
        <p :class="[ui.muted, ui.small, 'mt-1']">The <b class="font-serif italic">i</b> button explains the points exactly.</p>
      </section>
      <section :class="ui.note">
        <h3 class="font-bold">Fair play</h3>
        <ul class="mt-1 grid list-disc gap-1 pl-5">
          <li v-for="(line, i) in FAIR_PLAY" :key="line" :class="i === 0 && 'font-semibold'">{{ line }}</li>
        </ul>
      </section>
    </div>
    <section>
      <h3 class="font-bold">The games</h3>
      <dl class="mt-1 grid gap-2">
        <div v-for="[name, about] in GAME_TYPES" :key="name">
          <dt class="font-semibold">{{ name }}</dt>
          <dd :class="ui.small">{{ about }}</dd>
        </div>
      </dl>
      <p :class="[ui.small, 'mt-2']">Each game's start page says how many rounds it has, how long they are, and whether you can move.</p>
    </section>
  </div>
</template>
