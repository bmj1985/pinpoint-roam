<script setup>
import { ref } from 'vue'
import { confirmGoogle, currentUser } from '../../lib/firebase'
import { deleteMyData } from '../../lib/deleteData'
import { ui } from '../../lib/ui'

/** What the game stores and who can see it, for anyone to read, and Delete my data for signed-in players. With `columns` the list has two on computers, or three with the width. */
defineProps({ columns: Boolean })
const dialog = ref(null)
const busy = ref(false)
const done = ref(false)
const error = ref('')

function ask() {
  error.value = ''
  dialog.value.showModal()
}
async function remove() {
  busy.value = true
  error.value = ''
  try {
    if (!(await confirmGoogle())) return
    await deleteMyData()
    dialog.value.close()
    done.value = true
  } catch (e) {
    error.value = `Your data couldn't be deleted. ${e.message}`
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <fieldset :class="[ui.box, columns && 'lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start']">
    <legend :class="ui.legend">Privacy</legend>
    <details :class="columns && 'lg:col-span-full lg:row-start-1'">
      <summary class="cursor-pointer font-semibold">What we store</summary>
      <ul :class="[ui.small, 'mt-2 list-disc pl-5 [&>li]:mb-1.5 [&>li]:break-inside-avoid', columns && 'lg:columns-2 lg:gap-x-10 xl:columns-3']">
        <li><b>Google name, Google profile photo and account ID</b> (or the name you chose here): saved with each challenge you play or create. Other signed-in players can see them there.</li>
        <li><b>Scores, guesses and round times in challenges:</b> shown to the others in the challenge. Anyone signed in with its link or code can open it. Daily challenges, and ones their creator lists for everyone, are open to every player.</li>
        <li><b>Single player games:</b> if you're signed in, your name, settings and points are saved, and only whoever runs the game sees them. No other player sees your daily: only you and whoever runs the game see your daily's results, and any time and scoring you chose for it back when it had those settings.</li>
        <li><b>Streak, badges, wins, right and close guesses, countries guessed right and challenges you hid:</b> other players can see your streaks. The rest is shown only to you.</li>
        <li><b>Phone or a larger screen:</b> which one you started a challenge on, used to monitor the app, such as finding bugs that only affect phones.</li>
        <li><b>Round times and time away in challenges:</b> when each round starts and ends, and how often and how long you leave the game during it, but not where you go. Used to keep games fair and to fix problems. Only whoever runs the game sees it.</li>
        <li><b>Which pages of the game you open,</b> if you're signed in, so we can see how people use it. Only whoever runs the game sees it.</li>
        <li><b>Bug reports and feature requests you send:</b> your name and what you wrote, and for bugs also your browser and window size. Only whoever runs the game sees them.</li>
        <li><b>Your email address:</b> kept by the sign-in service, Google Firebase. Other players never see it.</li>
        <li><b>Daily totals,</b> such as games played, time zones and the countries single player rounds were in: counted without saying who.</li>
      </ul>
      <p :class="[ui.small, 'mt-2']">
        Whoever runs the game can see everything stored. It's kept on Google Firebase, and nothing is sold or used for ads.
        Maps, Street View and sign-in come from Google, under
        <a class="underline" href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google's privacy policy</a>.
      </p>
    </details>
    <button v-if="currentUser" type="button" :class="['justify-self-start font-semibold text-urgent underline', columns && 'lg:relative lg:col-start-2 lg:row-start-1']" @click="ask">Delete my data</button>
    <p v-if="done && !currentUser" role="status" class="font-semibold">Your data has been deleted. Sign back in any time to start again as a new player.</p>

    <dialog ref="dialog" :class="ui.dialog" aria-label="Delete my data" @cancel="busy && $event.preventDefault()">
      <div class="grid gap-3 p-6">
        <h2 class="text-[1.3rem] font-bold">Delete all your data?</h2>
        <p>
          This permanently deletes your scores and guesses from every challenge and leaderboard, and your streaks, badges
          and single player games. They can't be brought back.
        </p>
        <p>
          <b>You can still play afterwards.</b> Sign back in with the same Google account any time. You'll start as a
          new player, from zero, under your Google name.
        </p>
        <p :class="ui.small">
          Challenges you created stay for the other players, without your name. Google will first ask you to confirm it's you.
          Your Google account itself isn't affected.
        </p>
        <p v-if="error" role="alert" :class="[ui.small, 'text-urgent']">{{ error }}</p>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" :class="ui.btn" :disabled="busy" @click="dialog.close()">Cancel</button>
          <button type="button" :class="[ui.btn, 'border-urgent! bg-urgent! text-white!']" :disabled="busy" @click="remove">
            {{ busy ? 'Deleting…' : 'Delete everything' }}
          </button>
        </div>
      </div>
    </dialog>
  </fieldset>
</template>
