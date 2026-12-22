<script setup>
import { ref } from 'vue'
import { authReady, currentUser, signInWithGoogle, signOutUser } from '../../lib/firebase'
import PlayerBadge from './PlayerBadge.vue'
import { ui } from '../../lib/ui'
import { BADGES_PAGE, push, route } from '../../lib/route'

/** What signing in is for. */
defineProps({ why: { type: String, default: 'Challenges need a Google account.' } })
const error = ref('')

async function signIn() {
  error.value = ''
  try {
    await signInWithGoogle()
  } catch (e) {
    error.value = e.message
  }
}
</script>

<template>
  <div v-if="!authReady" :class="[ui.muted, ui.small, 'text-center']">Checking sign-in…</div>
  <div v-else-if="currentUser" class="flex items-center justify-between gap-2 text-[0.9rem]">
    <span class="min-w-0">
      Playing as <PlayerBadge :name="currentUser.name" :photo-u-r-l="currentUser.photoURL" class="font-semibold" />
    </span>
    <span class="flex flex-none gap-3">
      <a
        v-if="route.page !== 'badges'"
        :href="BADGES_PAGE"
        :class="[ui.tapLink, 'text-[0.8rem] text-[#6b7280] underline']"
        @click.prevent="push(BADGES_PAGE)"
      >Badges</a>
      <button :class="[ui.tapLink, 'text-[0.8rem] text-[#6b7280] underline']" @click="signOutUser()">Sign out</button>
    </span>
  </div>
  <template v-else>
    <button :class="[ui.btnPrimary, 'flex items-center justify-center gap-2']" @click="signIn">
      <svg class="size-4" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
      </svg>
      Sign in with Google
    </button>
    <p :class="[ui.muted, ui.small, 'text-center']">
      {{ why }}
      Only the name and profile photo from your Google account are shared.
    </p>
  </template>
  <p v-if="error" :class="ui.errorText">{{ error }}</p>
</template>
