<script setup>
import { computed, onMounted } from 'vue'
import { currentUser } from '../../lib/firebase'
import { FEWEST_GAMES, PRACTICE_GAMES, rankLine, TOP, topPlayers } from '../../lib/pastChallenges'
import { leave, leaveLabel } from '../../lib/route'
import { inColumns } from '../../lib/roundRankings'
import { switchTab } from '../../lib/keys'
import { ui } from '../../lib/ui'
import { roomy } from '../../lib/wide'
import { usePastStore } from '../../stores/past'
import AccountBar from '../account/AccountBar.vue'
import PlayerBadge from '../account/PlayerBadge.vue'
import HiddenNote from './HiddenNote.vue'
import PickOne from './PickOne.vue'
import PastList from './PastList.vue'

/** Closed challenges, each opening its final leaderboard, and the all-time standings. On computers both are in columns. */
const past = usePastStore()
onMounted(past.open)

const TABS = { past: 'Past', 'all-time': 'All-time' }
const FILTERS = { all: 'All', daily: 'Daily', mine: 'My challenges' }
const GROUPS = { daily: 'The Daily', mine: 'My challenges' }
const count = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`
/**
 * On computers, dailies are apart from challenges if there are both, as a daily takes less room. Phones have one list,
 * newest first.
 */
const groups = computed(() => {
  const kinds = [{ title: 'Dailies', rows: past.rows.filter((c) => c.daily) }, { title: 'Your challenges', rows: past.rows.filter((c) => !c.daily) }]
  const some = kinds.filter((g) => g.rows.length)
  return roomy.value && some.length > 1 ? some : [{ title: undefined, rows: past.rows }]
})
/** Challenges get twice the room of the dailies beside them. */
const groupColumns = computed(() => (groups.value.length > 1 ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-8' : ''))
const listed = computed(() => topPlayers(past.standings, past.uid))
/** The top players, in two columns on computers if there are more than five, and your own line under them if you're not one. */
const boards = computed(() => [...inColumns(listed.value.top, TOP / 2), ...(listed.value.below ? [[listed.value.me]] : [])])
const wideBoard = computed(() => listed.value.top.length > TOP / 2)
const points = (n) => Math.round(n).toLocaleString()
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
          <div v-if="past.rows.length" :class="groupColumns">
            <section v-for="g in groups" :key="g.title" :aria-label="g.title">
              <h2 v-if="g.title" class="border-b border-[#e5e0cf] pb-1 font-bold text-brand">{{ g.title }}</h2>
              <PastList :rows="g.rows" :across="roomy && past.filter === 'daily'" />
            </section>
          </div>
          <p v-else-if="!past.loading && !past.failed" :class="[ui.muted, 'text-center']">
            {{ past.filter === 'daily' ? 'No past dailies yet.' : 'Nothing here yet. Challenges you create or join show up here once they close.' }}
          </p>
          <HiddenNote />
          <button v-if="past.more && !past.loading" :class="ui.btn" @click="past.showMore()">Show more</button>
        </template>

        <template v-else>
          <PickOne v-model="past.group" :choices="GROUPS" />
          <p :class="[ui.muted, ui.small, 'text-center']">
            {{ `The top ${TOP} in ${past.group === 'daily' ? 'The Daily' : 'the challenges you played in'}, by average points per round.` }}
          </p>
          <template v-if="!past.loading && !past.failed">
            <p class="text-center font-semibold">{{ rankLine(past.standings, listed.me) }}</p>
            <!-- A long board goes on in a second column, and a short one stays narrow, with each name near its points. -->
            <div v-if="boards[0].length" :class="wideBoard ? 'grid gap-x-8 lg:grid-cols-2' : 'mx-auto w-full max-w-[560px]'">
              <table
                v-for="(part, i) in boards"
                :key="i"
                :class="['w-full self-start', listed.below && i === boards.length - 1 && 'mt-2 border-t-2 border-[#e5e0cf] lg:col-span-2']"
              >
                <tr v-for="p in part" :key="p.id" :class="p.id === past.uid && 'bg-[#fef3c7]'">
                  <td :class="[ui.td, 'w-8 pl-1 align-top font-bold']"><span class="inline-block min-w-7">{{ p.place === 1 && p.games >= FEWEST_GAMES ? '🏆' : `${p.place}.` }}</span></td>
                  <td :class="[ui.td, 'w-full max-w-0']">
                    <PlayerBadge :name="p.name" :photo-u-r-l="p.photoURL" class="max-w-full font-semibold" />
                    <span :class="[ui.muted, ui.small, 'block']">{{ p.games < FEWEST_GAMES ? `${p.games} of ${FEWEST_GAMES} games` : count(p.games, 'game') }} · {{ count(p.wins, 'win') }}</span>
                  </td>
                  <td :class="[ui.tdNum, 'pr-1 align-top whitespace-nowrap']">{{ points(p.average) }}</td>
                </tr>
              </table>
            </div>
            <details :class="ui.small">
              <summary class="cursor-pointer">How the ranking works</summary>
              <p :class="[ui.muted, 'mt-1']">
                Players are in order of their average points per round, out of 5,000, counted as if every round lasted 5 minutes.
                You need {{ FEWEST_GAMES }} games for a place of your own. Until then you share the next place with everyone else
                who has fewer. Your first {{ PRACTICE_GAMES }} games are practice: once you've played more, they no longer count toward your average.
                If you quit a daily partway, it still counts, with zero points for each round you didn't play.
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
