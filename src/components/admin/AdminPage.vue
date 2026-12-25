<script setup>
import { computed, ref, watch } from 'vue'
import { get, orderByKey, query, ref as dbRef, startAt } from 'firebase/database'
import { authReady, currentUser, firebaseConfigured, getDb, signInWithGoogle, signOutUser } from '../../lib/firebase'
import { worthALook } from '../../lib/cheatFlags'
import { evenPace, googleLoads, summarise } from '../../lib/adminStats'
import { firstDay, KEEP_DAYS, removeOldViews, VIEW_SPANS, wherePlayersGo } from '../../lib/pageStats'
import { ui } from '../../lib/ui'
import { challengeLink } from '../../stores/challenge'
import CopyLinkButton from '../CopyLinkButton.vue'
import AwayReport from './AwayReport.vue'
import BarList from './BarList.vue'
import ColumnChart from './ColumnChart.vue'
import FeedbackList from './FeedbackList.vue'
import LimitMeter from './LimitMeter.vue'
import LocationStats from './LocationStats.vue'

/**
 * Usage stats, at /admin. Anyone can open the page, but the database only
 * gives the numbers to accounts listed under `admins` (see database.rules.json).
 */

const SINGLE = '#0d9488'
const CHALLENGE = '#d97706'
const PHONE = '#7c3aed'
const WIDE = '#0d9488'
const SPANS = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All time']]
// What the job in Google Cloud aims to stay under each month (MONTH in job/index.js).
const MONTH_LIMIT = 9000

const span = ref(30)
const viewSpan = ref(VIEW_SPANS[0])
const data = ref(null)
const loading = ref(false)
const denied = ref(false)
const error = ref('')
const updated = ref(0)

async function load() {
  const user = currentUser.value?.uid
  loading.value = true
  error.value = ''
  denied.value = false
  try {
    const read = (path) => get(dbRef(getDb(), path)).then((s) => s.val())
    const [challenges, daily, single, solo, checks, limit, views, feedback] = await Promise.all([
      ...['challenges', 'stats/daily', 'singlePlayer'].map(read),
      // The rest of the page works without these.
      read('soloResults').catch(() => null),
      read('checks').catch(() => null),
      read('stats/limit').catch(() => null),
      get(query(dbRef(getDb(), 'pageViews'), orderByKey(), startAt(firstDay(Math.max(...VIEW_SPANS))))).then((s) => s.val()).catch(() => null),
      read('feedback').catch(() => null),
    ])
    if (currentUser.value?.uid !== user) return // signed out or switched meanwhile
    data.value = { challenges, daily, single, solo, checks, limit, views, feedback }
    updated.value = Date.now()
    removeOldViews()
  } catch (e) {
    if (currentUser.value?.uid !== user) return
    if (/permission/i.test(e.message)) denied.value = true
    else error.value = e.message
  } finally {
    loading.value = false
  }
}
watch(() => currentUser.value?.uid, (uid) => {
  data.value = null
  denied.value = false
  if (uid) load()
}, { immediate: true })

/** Shows a report marked done, or opened again, without reading everything again. */
function feedbackChanged({ uid, id }, done) {
  data.value.feedback[uid][id].done = done ? Date.now() : undefined
}

async function signIn() {
  error.value = ''
  await signInWithGoogle().catch((e) => (error.value = e.message))
}

const stats = computed(() => {
  const d = data.value
  return d && summarise(d.challenges, d.daily, d.single, span.value, updated.value, d.solo)
})
const google = computed(() => stats.value && googleLoads(stats.value.google, data.value.limit, updated.value))
const pages = computed(() => data.value && wherePlayersGo(data.value.views, viewSpan.value, updated.value))
const since = computed(() => (span.value ? updated.value - span.value * 86_400_000 : 0))
const suspects = computed(() => {
  const d = data.value
  return d ? worthALook(d.challenges, d.checks, since.value) : []
})
const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '–')
const tiles = computed(() => {
  const s = stats.value
  return [
    { label: 'Games started', value: s.games, note: `${s.singleGames.toLocaleString()} single, ${s.challengeGames.toLocaleString()} challenge` },
    { label: 'Rounds played', value: s.rounds },
    { label: 'Games finished', value: percent(s.singleFinished + s.challenges.finished, s.games) },
    { label: 'Visits', value: s.visits },
  ]
})
const challengeTiles = computed(() => {
  const c = stats.value.challenges
  return [
    { label: 'Created', value: c.created, note: `${c.open.length} open now` },
    { label: 'Different players', value: c.players },
    { label: 'Players per challenge', value: c.perChallenge?.toFixed(1) ?? '–' },
    { label: 'Finished', value: percent(c.finished, stats.value.challengeGames), note: `${c.finished} of ${stats.value.challengeGames} games` },
  ]
})
const settingsOf = (c) => [c.region, c.movement, `${c.rounds} rounds`, c.speed && 'Speed counts'].filter(Boolean).join(' · ')
const closing = (time) => new Date(time).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const card = 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 rounded-[20px] bg-paper p-5 shadow-[0_10px_30px_rgb(0_0_0/0.25)] sm:p-6'
const tileRow = 'grid grid-cols-2 gap-4 sm:grid-cols-4'
</script>

<template>
  <main v-if="!stats" :class="ui.screen">
    <div :class="[ui.card, ui.cardNarrow, 'text-center']">
      <h1 :class="ui.title">Usage stats</h1>
      <p v-if="!firebaseConfigured">This page needs the Firebase settings in <code>.env.local</code>.</p>
      <p v-else-if="!authReady || loading" :class="ui.muted">Loading…</p>
      <template v-else-if="!currentUser">
        <p :class="ui.muted">Only the game's owner can see this page.</p>
        <button :class="ui.btnPrimary" @click="signIn">Sign in with Google</button>
      </template>
      <template v-else-if="denied">
        <p>This Google account can't see the stats.</p>
        <p :class="[ui.muted, ui.small]">Account ID: <code class="break-all">{{ currentUser.uid }}</code></p>
        <button :class="ui.btn" @click="signOutUser()">Sign out</button>
      </template>
      <button v-else :class="ui.btn" @click="load">Try again</button>
      <p v-if="error" :class="ui.errorText">{{ error }}</p>
      <a href="/" class="text-[0.9rem] underline">Back to the game</a>
    </div>
  </main>

  <main v-else class="mx-auto grid max-w-[960px] xl:max-w-[1600px] grid-cols-[minmax(0,1fr)] gap-4 p-4">
    <header :class="card">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-[1.6rem] font-bold">Usage stats</h1>
        <div class="flex gap-4 text-[0.9rem]">
          <a href="/" class="underline">Back to the game</a>
          <button class="underline" @click="signOutUser()">Sign out</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-for="[days, label] in SPANS"
          :key="days"
          :aria-pressed="span === days"
          class="rounded-full border px-3 py-1 text-[0.85rem]"
          :class="span === days ? 'border-brand bg-brand text-white' : 'border-[#d1d5db] bg-white'"
          @click="span = days"
        >
          {{ label }}
        </button>
        <button :class="[ui.muted, 'ml-auto text-[0.85rem] underline']" :disabled="loading" @click="load">
          {{ loading ? 'Updating…' : 'Refresh' }}
        </button>
      </div>
      <p v-if="error" class="text-urgent">{{ error }}</p>
    </header>

    <!-- Two columns on wide screens. On others the second follows the first. -->
    <div class="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
      <div class="grid min-w-0 content-start gap-4">
        <section :class="card">
          <FeedbackList :all="data.feedback" @changed="feedbackChanged" />
        </section>

        <section :class="card">
          <h2 class="text-[1.2rem] font-bold">Activity</h2>
          <dl :class="tileRow">
            <div v-for="t in tiles" :key="t.label">
              <dt class="text-[0.85rem]">{{ t.label }}</dt>
              <dd class="text-[1.6rem] font-semibold">{{ t.value.toLocaleString() }}</dd>
              <dd v-if="t.note" :class="[ui.muted, 'text-[0.8rem]']">{{ t.note }}</dd>
            </div>
          </dl>
          <ColumnChart
            :title="`Games per ${stats.unit}`"
            :buckets="stats.buckets"
            :series="[{ key: 'single', name: 'Single player', color: SINGLE }, { key: 'challenge', name: 'Challenge', color: CHALLENGE }]"
          />
          <div>
            <ColumnChart :title="`Players per ${stats.unit}`" :buckets="stats.buckets" :series="[{ key: 'players', name: 'Players', color: SINGLE }]" />
            <p :class="[ui.muted, ui.small, 'mt-2']">
              Signed-in players who played at least one round, counted once per {{ stats.unit }}. Players who weren't signed in can't be told apart, so they're left out.
            </p>
          </div>
          <div>
            <h3 class="font-semibold">Average score per round</h3>
            <table class="mt-1 w-full max-w-md text-[0.85rem]">
              <thead>
                <tr class="text-left text-[#6b7280]">
                  <th class="font-normal">Movement</th>
                  <th class="font-normal">Scoring</th>
                  <th class="text-right font-normal">Rounds</th>
                  <th class="text-right font-normal">Average</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in stats.styles" :key="s.label + s.scoring" class="border-t border-[#e5e0cf]">
                  <td class="py-1">{{ s.label }}</td>
                  <td class="py-1">{{ s.scoring }}</td>
                  <td class="py-1 text-right tabular-nums">{{ s.rounds.toLocaleString() }}</td>
                  <td class="py-1 text-right font-semibold tabular-nums">{{ s.average?.toLocaleString() ?? '–' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section :class="card">
          <div>
            <h2 class="text-[1.2rem] font-bold">Where players go</h2>
            <p :class="[ui.muted, ui.small]">
              Pages opened by signed-in players, yours left out. Counted from the day this section went live. Visits older than {{ KEEP_DAYS }} days are removed. Showing the last:
            </p>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="days in VIEW_SPANS"
                :key="days"
                :aria-pressed="viewSpan === days"
                class="rounded-full border px-3 py-1 text-[0.85rem]"
                :class="viewSpan === days ? 'border-brand bg-brand text-white' : 'border-[#d1d5db] bg-white'"
                @click="viewSpan = days"
              >
                {{ days }} days
              </button>
            </div>
          </div>
          <template v-if="pages.players">
            <div>
              <h3 class="font-semibold">After finishing a challenge, players went to</h3>
              <p :class="[ui.muted, ui.small]">The next page they opened from its leaderboard. "Closed the game" means no further page in that visit.</p>
            </div>
            <div v-if="pages.after.length" class="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              <BarList v-for="a in pages.after" :key="a.title" :title="`${a.title} (${a.games})`" :rows="a.rows" :color="CHALLENGE" of="finished games" />
            </div>
            <p v-else :class="ui.muted">No challenges finished in this period.</p>
            <table class="w-full max-w-md text-[0.85rem]">
              <thead>
                <tr class="text-left text-[#6b7280]">
                  <th class="font-normal">Page</th>
                  <th class="text-right font-normal">Times opened</th>
                  <th class="pl-4 text-right font-normal">Players</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in pages.pages" :key="p.path" class="border-t border-[#e5e0cf]">
                  <td class="py-1">{{ p.label }}</td>
                  <td class="py-1 text-right font-semibold tabular-nums">{{ p.opened.toLocaleString() }}</td>
                  <td class="py-1 text-right tabular-nums">{{ p.players }}</td>
                </tr>
              </tbody>
            </table>
          </template>
          <p v-else :class="ui.muted">No pages counted in this period.</p>
        </section>

        <section :class="card">
          <div>
            <h2 class="text-[1.2rem] font-bold">Worth a look</h2>
            <p :class="[ui.muted, ui.small]">
              Challenge and daily games with a score that doesn't add up, two or more fast and very close guesses, a guess past
              the time limit, or a very close guess after 20 seconds or more away. These are hints, not proof: a text message
              or a lucky guess can cause one. Players don't see this.
            </p>
          </div>
          <ul v-if="suspects.length" class="grid max-h-[32rem] gap-4 overflow-y-auto">
            <li v-for="p in suspects" :key="p.id" class="min-w-0">
              <h3 class="font-semibold break-words">{{ p.name }}</h3>
              <div v-for="(r, i) in p.reasons" :key="i" class="mt-1 border-t border-[#e5e0cf] pt-1 text-[0.85rem]">
                <p>{{ r.text }}</p>
                <p :class="[ui.muted, 'break-words']">{{ r.challenge || 'Challenge' }} · {{ r.code }}</p>
              </div>
            </li>
          </ul>
          <p v-else :class="ui.muted">Nothing stands out in this period.</p>
        </section>

        <section :class="card">
          <AwayReport :data="data" :since="since" />
        </section>

        <section :class="card">
          <div>
            <h2 class="text-[1.2rem] font-bold">Phone or computer</h2>
            <p :class="[ui.muted, ui.small]">
              Challenge games started on a phone (the game's phone layout: under 640 pixels wide or 500 tall) or on a desktop
              or tablet. Counted from the day this section went live.
            </p>
          </div>
          <template v-if="stats.devices.counted">
            <BarList title="Games started" :rows="stats.devices.rows" :color="PHONE" />
            <ColumnChart
              :title="`Games per ${stats.unit} by device`"
              :buckets="stats.buckets"
              :series="[{ key: 'phone', name: 'Phone', color: PHONE }, { key: 'wide', name: 'Desktop or tablet', color: WIDE }]"
            />
          </template>
          <p v-else :class="ui.muted">No challenge games counted in this period.</p>
          <div>
            <h3 class="font-semibold">Average score per round</h3>
            <p :class="[ui.muted, ui.small]">
              The 10 players with the most challenge rounds on each come first, without their names. Player 1 has played the most rounds overall. Speed and accuracy games are mixed together here.
            </p>
          </div>
          <div class="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <table v-for="d in stats.devices.scores" :key="d.label" :aria-label="d.label" class="w-full self-start text-[0.85rem]">
              <thead>
                <tr class="text-left">
                  <th class="pb-1 font-semibold">{{ d.label }}</th>
                  <th class="pb-1 text-right font-normal text-[#6b7280]">Rounds</th>
                  <th class="pb-1 text-right font-normal text-[#6b7280]">Average</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="d.rounds" class="border-t border-[#e5e0cf] font-semibold">
                  <td class="py-1">All {{ d.players }} {{ d.players === 1 ? 'player' : 'players' }}</td>
                  <td class="py-1 text-right tabular-nums">{{ d.rounds.toLocaleString() }}</td>
                  <td class="py-1 text-right tabular-nums">{{ d.average.toLocaleString() }}</td>
                </tr>
                <tr v-for="p in d.top" :key="p.id" class="border-t border-[#e5e0cf]">
                  <td class="py-1 break-words">{{ p.name }}</td>
                  <td class="py-1 text-right tabular-nums">{{ p.rounds.toLocaleString() }}</td>
                  <td class="py-1 text-right tabular-nums">{{ p.average.toLocaleString() }}</td>
                </tr>
                <tr v-if="!d.rounds" class="border-t border-[#e5e0cf]">
                  <td colspan="3" :class="[ui.muted, 'py-1']">No challenge games in this period.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div class="grid min-w-0 content-start gap-4">
        <section :class="card">
          <div>
            <h2 class="text-[1.2rem] font-bold">Settings used</h2>
            <p :class="[ui.muted, ui.small]">Games started with each choice, single player and challenges together. Games without a time limit are Accuracy only.</p>
          </div>
          <div class="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <BarList v-for="s in stats.settings" :key="s.title" :title="s.title" :rows="s.rows" :color="SINGLE" />
          </div>
        </section>

        <section :class="card">
          <LocationStats :data="data" :span="span" :now="updated" />
        </section>

        <section :class="card">
          <div>
            <h2 class="text-[1.2rem] font-bold">Where games come from</h2>
            <p :class="[ui.muted, ui.small]">
              Games started in each time zone, as set on the player's device. Counted from the day this section went live.
            </p>
          </div>
          <BarList v-if="stats.zones.length" title="Time zone" :rows="stats.zones" :color="SINGLE" />
          <p v-else :class="ui.muted">No games counted in this period.</p>
        </section>

        <section :class="card">
          <h2 class="text-[1.2rem] font-bold">Challenges</h2>
          <dl :class="tileRow">
            <div v-for="t in challengeTiles" :key="t.label">
              <dt class="text-[0.85rem]">{{ t.label }}</dt>
              <dd class="text-[1.6rem] font-semibold">{{ t.value.toLocaleString() }}</dd>
              <dd v-if="t.note" :class="[ui.muted, 'text-[0.8rem]']">{{ t.note }}</dd>
            </div>
          </dl>
          <div v-if="stats.challenges.open.length">
            <h3 class="font-semibold">Open now</h3>
            <ul class="mt-1 text-[0.85rem]">
              <li v-for="c in stats.challenges.open" :key="c.code" class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#e5e0cf] py-2">
                <b class="text-[1.2rem] tracking-[0.12em] text-brand">{{ c.code }}</b>
                <CopyLinkButton class="rounded-full border border-[#d1d5db] bg-white px-3 py-1" :link="challengeLink(c.code)" />
                <span class="basis-full sm:basis-auto">
                  <template v-if="c.name"><b class="wrap-anywhere">{{ c.name }}</b><br /></template>
                  {{ settingsOf(c) }}<br />
                  <span class="text-[#6b7280]">Closes {{ closing(c.closesAt) }} · {{ c.players ? `${c.finished} of ${c.players} finished` : 'no players yet' }}</span>
                </span>
              </li>
            </ul>
          </div>
          <div v-if="stats.challenges.list.length" class="max-h-80 overflow-auto">
            <table class="w-full text-[0.85rem]">
              <thead>
                <tr class="text-left text-[#6b7280]">
                  <th class="pr-3 font-normal">Created</th>
                  <th class="pr-3 font-normal">Settings</th>
                  <th class="pr-3 font-normal">Finished</th>
                  <th class="font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(c, i) in stats.challenges.list" :key="i" class="border-t border-[#e5e0cf]">
                  <td class="py-1.5 pr-3 whitespace-nowrap">{{ c.day.slice(5).replace('-', '/') }}</td>
                  <td class="py-1.5 pr-3"><template v-if="c.name"><b class="wrap-anywhere">{{ c.name }}</b><br /></template>{{ settingsOf(c) }}</td>
                  <td class="py-1.5 pr-3 whitespace-nowrap">{{ c.finished }} of {{ c.players }}</td>
                  <td class="py-1.5">{{ c.open ? 'Open' : 'Closed' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else :class="ui.muted">No challenges in this period.</p>
        </section>

        <section :class="card">
          <div>
            <h2 class="text-[1.2rem] font-bold">Players</h2>
            <p :class="[ui.muted, ui.small]">Games, rounds and average score per round. Single player games are listed only if the player was signed in, from the day that was added.</p>
          </div>
          <div v-if="stats.players.length" class="max-h-80 overflow-auto">
            <table class="w-full text-[0.85rem]">
              <thead>
                <tr class="text-left text-[#6b7280]">
                  <th class="pr-2 font-normal">Name</th>
                  <th class="pr-2 text-right font-normal">Games</th>
                  <th class="pr-2 text-right font-normal">Rounds</th>
                  <th class="text-right font-normal">Average</th>
                </tr>
              </thead>
              <tbody v-for="p in stats.players" :key="p.id" class="border-t border-[#e5e0cf]">
                <tr>
                  <th scope="rowgroup" colspan="4" class="pt-1.5 text-left font-semibold break-words">
                    {{ p.name }}
                    <span class="font-normal whitespace-nowrap text-[#6b7280]">· last played {{ p.day.slice(5).replace('-', '/') }}</span>
                  </th>
                </tr>
                <tr v-for="t in p.rows" :key="t.label">
                  <td class="pr-2 pb-1.5 whitespace-nowrap text-[#6b7280]">{{ t.label }}</td>
                  <td class="pr-2 pb-1.5 text-right tabular-nums">{{ t.games }}</td>
                  <td class="pr-2 pb-1.5 text-right tabular-nums">{{ t.rounds }}</td>
                  <td class="pb-1.5 text-right tabular-nums">{{ t.average?.toLocaleString() ?? '–' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else :class="ui.muted">No signed-in players in this period.</p>
        </section>

        <section :class="card">
          <div>
            <h2 class="text-[1.2rem] font-bold">Google usage</h2>
            <p :class="[ui.muted, ui.small]">
              The two totals are Google's own count of maps and Street View together, testing included, updated every hour.
              The charts are the game's count, for the live site only. See also <a class="underline" href="https://console.cloud.google.com/google/maps-apis/metrics" target="_blank" rel="noopener">Google Cloud's numbers</a>.
              Days and months follow Pacific time, like Google's limits.
            </p>
          </div>
          <div class="grid gap-5 sm:grid-cols-2">
            <LimitMeter label="Loads today (Google's limit)" :value="google.today.total" :split="google.today" :limit="google.limit" />
            <LimitMeter label="Loads this month (our target)" :value="google.month.total" :split="google.month" :limit="MONTH_LIMIT" :pace="evenPace(MONTH_LIMIT, updated)" />
          </div>
          <div class="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <ColumnChart :title="`Map loads per ${stats.unit}`" :buckets="stats.buckets" :series="[{ key: 'maps', name: 'Map loads', color: SINGLE }]" />
            <ColumnChart :title="`Street View loads per ${stats.unit}`" :buckets="stats.buckets" :series="[{ key: 'viewers', name: 'Street View loads', color: SINGLE }]" />
          </div>
        </section>
      </div>
    </div>
    <p class="text-center text-[0.85rem] text-white">
      Single player, visits and Google usage are counted only from the day this page went live.
    </p>
  </main>
</template>
