<script setup>
import { computed, onMounted } from 'vue'
import { currentUser } from '../../lib/firebase'
import { FEWEST_GAMES, PRACTICE_GAMES } from '../../lib/pastChallenges'
import { shortName } from '../../lib/playerNames'
import { leave, leaveLabel } from '../../lib/route'
import { inColumns, ordinal } from '../../lib/roundRankings'
import { switchTab } from '../../lib/keys'
import { ui } from '../../lib/ui'
import { useChallengeStore } from '../../stores/challenge'
import { usePastStore } from '../../stores/past'
import AccountBar from '../account/AccountBar.vue'
import PlayerBadge from '../account/PlayerBadge.vue'
import HiddenNote from './HiddenNote.vue'
import PickOne from './PickOne.vue'
import RemoveChallenge from './RemoveChallenge.vue'

/** Closed challenges, each opening its final leaderboard, and the all-time standings. On computers both are in columns. */
const ch = useChallengeStore()
const past = usePastStore()
onMounted(past.open)

const TABS = { past: 'Past', 'all-time': 'All-time' }
const FILTERS = { all: 'All', daily: 'Daily', mine: 'My challenges' }
const GROUPS = { daily: 'The Daily', mine: 'My challenges' }
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const count = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`
const boards = computed(() => inColumns([...past.standings.ranked, ...past.standings.waiting]))
const points = (n) => Math.round(n).toLocaleString()

/** "Luke S. won · you came 2nd of 5", or what there is to say with one player. */
function outcome({ winners, finished, myPlace }) {
  const names = winners.map((w) => (w.id === past.uid ? 'You' : shortName(w.name))).join(' and ')
  if (finished === 1) return `Only ${names === 'You' ? 'you' : names} finished`
  const won = `${names} ${winners.length > 1 ? 'tied' : 'won'}`
  return myPlace > 1 ? `${won} · you came ${ordinal(myPlace)} of ${finished}` : `${won} · ${finished} finished`
}
</script>

<template>
  <main :class="ui.screen">
    <div :class="[ui.card, 'max-w-[520px]', currentUser && ui.cardColumns]">
      <h1 :class="ui.title">Past challenges</h1>
      <AccountBar />
      <template v-if="currentUser">
        <div :class="ui.tabs" role="tablist" @keydown="switchTab">
          <button
            v-for="(label, key) in TABS"
            :key="key"
            role="tab"
            :aria-selected="past.tab === key"
            :class="[ui.tab, past.tab === key && ui.tabOn]"
            @click="past.tab = key"
          >{{ label }}</button>
        </div>

        <template v-if="past.tab === 'past'">
          <PickOne v-model="past.filter" :choices="FILTERS" />
          <ul v-if="past.rows.length" :class="ui.listColumns">
            <li v-for="c in past.rows" :key="c.code" :class="ui.listItem">
              <button class="flex w-full items-center justify-between gap-3 py-2 text-left" :disabled="!!ch.busy" @click="ch.open(c.code)">
                <span class="min-w-0" :class="ui.small">
                  <span class="block text-[1rem] font-bold wrap-anywhere">{{ c.name || c.about }}<span v-if="c.creator" class="text-[0.85rem] font-normal text-[#6b7280]"> · {{ c.creator }}</span></span>
                  <span class="block">{{ outcome(c) }}</span>
                  <!-- A daily's track and day are in its name. -->
                  <span v-if="!c.daily" :class="[ui.muted, 'block']"><template v-if="c.name">{{ c.about }} · </template>closed {{ date.format(c.closesAt) }}</span>
                </span>
                <span aria-hidden="true" :class="[ui.muted, 'text-[1.3rem]']">›</span>
              </button>
              <RemoveChallenge
                v-if="c.removal"
                :code="c.code" :name="c.name || c.about" :removal="c.removal" :played="c.played"
                :class="[ui.muted, ui.small, '-mt-2 block pb-1']"
                @deleted="past.forget"
              />
            </li>
          </ul>
          <p v-else-if="!past.loading && !past.failed" :class="[ui.muted, 'text-center']">
            {{ past.filter === 'daily' ? 'No past dailies yet.' : 'Nothing here yet. Challenges you create or join show up here once they close.' }}
          </p>
          <HiddenNote />
          <button v-if="past.more && !past.loading" :class="ui.btn" @click="past.showMore()">Show more</button>
        </template>

        <template v-else>
          <PickOne v-model="past.group" :choices="GROUPS" />
          <p :class="[ui.muted, ui.small, 'text-center']">
            {{ past.group === 'daily' ? 'Everyone who has finished The Daily.' : 'Only challenges you played in.' }}
          </p>
          <template v-if="!past.loading && !past.failed">
            <p v-if="!past.standings.ranked.length" class="text-center">Nobody has finished {{ FEWEST_GAMES }} games yet.</p>
            <!-- A long board goes on in a second column, and a short one stays narrow, with each name near its points. -->
            <div v-if="boards[0].length" :class="boards.length > 1 ? 'grid gap-x-8 lg:grid-cols-2' : 'mx-auto w-full max-w-[560px]'">
              <table v-for="(part, i) in boards" :key="i" class="w-full self-start">
                <tr v-for="p in part" :key="p.id" :class="p.id === past.uid && 'bg-[#fef3c7]'">
                  <td :class="[ui.td, 'w-8 pl-1 align-top font-bold']">{{ p.place === 1 ? '🏆' : p.place ? `${p.place}.` : '' }}</td>
                  <td :class="[ui.td, 'w-full max-w-0']">
                    <PlayerBadge :name="p.name" :photo-u-r-l="p.photoURL" class="max-w-full font-semibold" />
                    <span :class="[ui.muted, ui.small, 'block']"><template v-if="p.average != null">avg {{ points(p.average) }} · </template>{{ count(p.games, 'game') }} · {{ count(p.wins, 'win') }}</span>
                  </td>
                  <td :class="[ui.tdNum, 'pr-1 align-top whitespace-nowrap']">
                    <template v-if="p.place">{{ points(p.rating) }}</template>
                    <span v-else :class="[ui.muted, ui.small, 'font-normal']">{{ p.games }}/{{ FEWEST_GAMES }}</span>
                  </td>
                </tr>
              </table>
            </div>
            <details :class="ui.small">
              <summary class="cursor-pointer">How the rating works</summary>
              <p :class="[ui.muted, 'mt-1']">
                It's your average points per round, out of 5,000, counted as if every round lasted 5 minutes. With only a few games it's pulled toward everyone's
                average, so a lucky run counts for less than many good games. You need {{ FEWEST_GAMES }} finished games to be ranked,
                and your first {{ PRACTICE_GAMES }} are practice: they don't count toward your average.
              </p>
            </details>
          </template>
        </template>

        <p v-if="past.loading" :class="[ui.muted, 'text-center']">Loading…</p>
        <p v-if="past.failed" :class="[ui.cardError, 'text-center']">Couldn't load the past challenges. Check your connection and open this page again.</p>
      </template>
      <button :class="ui.btn" @click="leave('past')">{{ leaveLabel }}</button>
    </div>
  </main>
</template>
