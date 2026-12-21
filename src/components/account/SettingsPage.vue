<script setup>
import { computed } from 'vue'
import { authReady, accountDetails, currentUser, firebaseConfigured, signOutUser } from '../../lib/firebase'
import { BADGES } from '../../lib/badges'
import { BADGES_PAGE, leave, push } from '../../lib/route'
import { reduceMotion, units } from '../../lib/settings'
import { usePlayerStore } from '../../stores/player'
import { ui } from '../../lib/ui'
import AccountBar from './AccountBar.vue'
import NameForm from './NameForm.vue'
import PrivacyBox from './PrivacyBox.vue'
import StreakLines from './StreakLines.vue'

/** Display choices for this device, and for signed-in players their name, badges and account. */
const player = usePlayerStore()
const UNITS = [['miles', 'Miles'], ['km', 'Kilometers']]
const earned = computed(() => BADGES.filter((b) => player.saved.badges?.[b.id]))
const google = computed(() => currentUser.value && accountDetails())
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, ui.cardNarrow]">
      <h1 :class="ui.title">Settings</h1>

      <fieldset :class="ui.box">
        <legend :class="ui.legend">Display</legend>
        <div role="group" aria-label="Distances in" :class="ui.tabs">
          <button
            v-for="[value, label] in UNITS"
            :key="value"
            type="button"
            :aria-pressed="units === value"
            :class="[ui.tab, units === value && ui.tabOn]"
            @click="units = value"
          >{{ label }}</button>
        </div>
        <div>
          <label class="flex items-center gap-2 font-semibold">
            <input v-model="reduceMotion" type="checkbox" class="size-4 accent-brand" aria-describedby="motion-about" />
            Reduce motion
          </label>
          <p id="motion-about" :class="[ui.muted, ui.small]">
            Maps zoom in jumps, and each step in Street View cuts to the next spot instead of gliding.
          </p>
        </div>
        <p :class="[ui.muted, ui.small]">Remembered on this device.</p>
      </fieldset>

      <template v-if="currentUser">
        <NameForm :key="currentUser.uid" />

        <fieldset :class="ui.box">
          <legend :class="ui.legend">Badges and streak</legend>
          <StreakLines />
          <p>{{ earned.length }} of {{ BADGES.length }} badges</p>
          <div v-if="earned.length" class="flex flex-wrap gap-2 text-[1.6rem] leading-none">
            <span v-for="b in earned" :key="b.id" role="img" :aria-label="b.name" :title="b.name">{{ b.icon }}</span>
          </div>
          <a :href="BADGES_PAGE" class="justify-self-start underline" @click.prevent="push(BADGES_PAGE)">See all badges</a>
        </fieldset>
      </template>

      <fieldset v-if="firebaseConfigured" :class="ui.box">
        <legend :class="ui.legend">Account</legend>
        <AccountBar v-if="!authReady || !currentUser" />
        <template v-else>
          <div class="flex min-w-0 items-center gap-3">
            <img v-if="currentUser.photoURL" :src="currentUser.photoURL" alt="" referrerpolicy="no-referrer" class="size-10 flex-none rounded-full object-cover" />
            <div class="min-w-0">
              <p class="font-semibold wrap-anywhere">{{ google?.googleName }}</p>
              <p v-if="google?.email" :class="[ui.muted, ui.small, 'wrap-anywhere']">{{ google.email }} (only you see this)</p>
            </div>
          </div>
          <button type="button" :class="ui.btn" @click="signOutUser()">Sign out</button>
        </template>
      </fieldset>

      <PrivacyBox />

      <button :class="ui.btn" @click="leave('settings')">Back to menu</button>
    </div>
  </main>
</template>
