<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { authReady, accountDetails, currentUser, firebaseConfigured, signOutUser } from '../../lib/firebase'
import { BADGES, TRACKS, trackLevel } from '../../lib/badges'
import { BADGES_PAGE, leave, push } from '../../lib/route'
import { units } from '../../lib/settings'
import { usePlayerStore } from '../../stores/player'
import { ui } from '../../lib/ui'
import AccountBar from './AccountBar.vue'
import FeedbackBox from './FeedbackBox.vue'
import NameForm from './NameForm.vue'
import PrivacyBox from './PrivacyBox.vue'
import StreakLines from './StreakLines.vue'

/**
 * The Settings window over the start screen: display choices for this device, and for signed-in players their name,
 * badges and account. It shows while the address is "/settings", so the browser's Back button closes it too.
 */
const dialog = ref(null)
/** On computers the window is nearly as wide as the start card behind it, in two columns, or three with the width, once there's enough to fill them. */
const columns = computed(() => currentUser.value || !authReady.value)
let pressedOutside = false // selecting text and letting go outside the window isn't a click outside
onMounted(() => dialog.value.showModal())
// Closing it, rather than just taking it away, puts the keyboard focus back on the gear.
onBeforeUnmount(() => dialog.value.close())

const player = usePlayerStore()
const UNITS = [['miles', 'Miles'], ['km', 'Kilometers']]
const earned = computed(() => [
  ...BADGES.filter((b) => player.saved.badges?.[b.id]),
  ...TRACKS.map((t) => trackLevel(t, player.saved).tier).filter(Boolean),
])
const google = computed(() => currentUser.value && accountDetails())
</script>

<template>
  <!-- The dialog has no padding of its own, so a click on it is a click outside the content. -->
  <dialog
    ref="dialog"
    :class="[ui.dialog, ui.dialogHome, columns && ui.dialogColumns]"
    aria-label="Settings"
    @pointerdown="pressedOutside = $event.target === dialog"
    @click.self="pressedOutside && dialog.close()"
    @close="leave('settings')"
  >
    <div class="flex max-h-[90dvh] flex-col">
      <div class="flex items-center justify-between gap-3 px-6 pt-6 pb-4 lg:pt-5 lg:pb-2">
        <h2 class="text-[1.4rem] font-bold">Settings</h2>
        <div class="flex items-center gap-3">
          <FeedbackBox v-if="firebaseConfigured" />
          <button type="button" :class="ui.closeBtn" aria-label="Close" autofocus @click="dialog.close()">✕</button>
        </div>
      </div>
      <div class="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto px-6 pb-6 lg:gap-3 lg:pb-5">
        <div :class="['grid min-w-0 gap-4', columns && 'lg:grid-cols-2 xl:grid-cols-3 lg:[&_fieldset]:gap-2 lg:[&_fieldset]:pb-3 lg:items-start xl:items-stretch xl:[&_fieldset]:content-start']">
          <!-- With the width, Display and the name have a column each. -->
          <div :class="['grid min-w-0 gap-4', columns && 'xl:contents']">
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
              <p :class="[ui.muted, ui.small]">Remembered on this device.</p>
            </fieldset>

            <NameForm v-if="currentUser" :key="currentUser.uid" />
          </div>
          <div class="grid min-w-0 gap-4 lg:gap-3">

            <fieldset v-if="currentUser" :class="ui.box">
              <legend :class="ui.legend">Badges and streak</legend>
              <StreakLines />
              <p class="flex flex-wrap justify-between gap-x-3">
                {{ earned.length }} of {{ BADGES.length + TRACKS.length }} badges
                <a :href="BADGES_PAGE" class="underline" @click.prevent="push(BADGES_PAGE)">See all badges</a>
              </p>
              <div v-if="earned.length" class="flex flex-wrap gap-2 text-[1.6rem] leading-none lg:gap-1 lg:text-[1.5rem]">
                <span v-for="b in earned" :key="b.id" role="img" :aria-label="b.name" :title="b.name">{{ b.icon }}</span>
              </div>
            </fieldset>

            <fieldset v-if="firebaseConfigured" :class="ui.box">
              <legend :class="ui.legend">Account</legend>
              <AccountBar v-if="!authReady || !currentUser" />
              <!-- Sign out goes beside the name if there's room, which keeps the window shorter than the start card. -->
              <div v-else class="flex flex-wrap items-center gap-3">
                <img v-if="currentUser.photoURL" :src="currentUser.photoURL" alt="" referrerpolicy="no-referrer" class="size-10 flex-none rounded-full object-cover" />
                <div class="min-w-0 flex-[1_1_10rem]">
                  <p class="font-semibold wrap-anywhere">{{ google?.googleName }}</p>
                  <p v-if="google?.email" :class="[ui.muted, ui.small, 'wrap-anywhere']">{{ google.email }} (only you see this)</p>
                </div>
                <button type="button" :class="[ui.btn, 'grow lg:grow-0']" @click="signOutUser()">Sign out</button>
              </div>
            </fieldset>
          </div>
        </div>

        <PrivacyBox :columns="!!columns" />
      </div>
    </div>
  </dialog>
</template>
