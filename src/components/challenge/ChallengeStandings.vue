<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useChallengeStore } from '../../stores/challenge'
import { addMarker, addGuessLine, fitTo, COLORS, explore } from '../../lib/mapHelpers'
import { takeMap } from '../../lib/sharedMap'
import { formatDistance, hasSum } from '../../lib/geo'
import { formatCountdown } from '../../lib/time'
import ShareBox from './ShareBox.vue'
import RoundBreakdown from '../RoundBreakdown.vue'
import ScoringInfo from '../ScoringInfo.vue'
import SpeedScore from '../SpeedScore.vue'
import { MOVEMENTS } from '../../lib/movement'
import { leaveLabel } from '../../lib/route'
import { ui } from '../../lib/ui'
import { compact } from '../../lib/compact'
import { wide } from '../../lib/wide'
import PlayerBadge from '../account/PlayerBadge.vue'
import RoundTabs from './RoundTabs.vue'
import ShareResultButton from './ShareResultButton.vue'
import { usePlayerStore } from '../../stores/player'
import { streakOn } from '../../lib/badges'
import { trackOfCode } from '../../lib/daily'
import NextDailyCard from './NextDailyCard.vue'
import PhoneViewSwitch from './PhoneViewSwitch.vue'
import MapTypeSwitch from '../MapTypeSwitch.vue'
import { finalMapPins, finalRanking, inColumns, mapPadding, ordinal, roundRanking } from '../../lib/roundRankings'
import { tookTopScore } from '../../lib/topScore'
import Confetti from '../Confetti.vue'

const ch = useChallengeStore()
/**
 * Whether you've just finished and taken the top score: said in words until you leave, and with confetti once,
 * unless the device asks for less motion. Decided once your own result is on the board.
 */
const topScore = ref(false)
const confetti = ref(false)
watch(() => ch.justFinished && ch.standings.some((p) => p.id === ch.uid), (ready) => {
  if (!ready) return
  ch.justFinished = false
  topScore.value = tookTopScore(ch.standings, ch.uid)
  confetti.value = topScore.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}, { immediate: true })
const el = ref(null)
const card = ref(null)
/** Whether Street View is open over the map: the card and buttons step aside. */
const exploring = ref(false)
const mapType = ref(null)
/**
 * Phones show the leaderboard and the map one at a time: behind the card,
 * the pins were hidden and the map couldn't be panned. The map (and its
 * Google load) only comes when asked for.
 */
const phoneView = ref('board')
const phoneMap = computed(() => compact.value && phoneView.value === 'map')
const withMap = computed(() => !compact.value || phoneMap.value)
let session
const getMap = () => (session?.active ? session.map : null)
/** The tab picked: a round's index, or FINAL. The leaderboard opens on Final. */
const FINAL = -1
const shownRound = ref(FINAL)
let map
let drawn = []

const closesIn = computed(() => formatCountdown(ch.closesAt - ch.now))
const rows = computed(() =>
  shownRound.value === FINAL ? finalRanking(ch.standings) : roundRanking(ch.standings, shownRound.value),
)
/** A long board has two columns on wide screens, and a wider card. That still leaves the map its half (see mapPadding). */
const parts = computed(() => (wide.value && !compact.value ? inColumns(rows.value) : [rows.value]))
const twoColumns = computed(() => parts.value.length > 1)
const showsFinal = computed(() => shownRound.value === FINAL)
/** In two columns, if any score in a round has its sum on a second line, every row is as tall, so the columns line up. */
const twoLines = computed(() => twoColumns.value && !showsFinal.value && rows.value.some((p) => hasSum(p.round)))
/** 🏆 for the winners: the best total on Final, the best score in a round. */
const wins = (p) => (showsFinal.value ? p.place === 1 : p.winner)

/** Where the map's points can go: clear of the leaderboard card, if it's over the map. */
const padding = () =>
  mapPadding(phoneMap.value ? null : card.value?.getBoundingClientRect(), el.value.getBoundingClientRect(), { switchAtBottom: compact.value })

/** On the phone map, whose pin is whose: on Final yours and each round's winner, on a round everyone who guessed. */
const pinKey = computed(() => {
  if (!showsFinal.value) return rows.value.filter((p) => p.round && !p.round.timedOut)
  const seen = new Map()
  for (const { guesses } of finalMapPins(ch.standings, ch.locations, ch.uid)) {
    for (const g of guesses) if (!seen.has(g.id)) seen.set(g.id, ch.standings.find((p) => p.id === g.id) ?? g)
  }
  return [...seen.values()]
})

/** What a pin's tooltip says about a guess on the Final map. */
function guessTitle(round, g) {
  const whose = g.mine ? 'your guess' : `${g.name}'s guess`
  return `Round ${round}: ${whose}${g.winner ? ', the winner' : ''}`
}

/**
 * Redraws the chosen tab. Final: every round's answer, numbered, with your
 * guess and the round winner's joined to it. A round: its answer and every
 * finished player's pin.
 */
let drawing = 0
const hide = (o) => (o.setMap ? o.setMap(null) : (o.map = null))
async function draw() {
  const s = session
  const m = map
  if (!m || !s?.active) return
  const turn = ++drawing
  drawn.forEach(hide)
  drawn = []
  const tab = shownRound.value
  // A newer draw (another tab picked) takes over: drop what this one still makes.
  const keep = (o) => (turn === drawing ? drawn.push(s.keep(o)) : hide(o))
  if (tab === FINAL) {
    const points = []
    for (const { label, answer, guesses } of finalMapPins(ch.standings, ch.locations, ch.uid)) {
      points.push(answer)
      keep(await addMarker(m, answer, { color: COLORS.answer, label, title: `Round ${label}` }))
      for (const g of guesses) {
        const guess = { lat: g.lat, lng: g.lng }
        points.push(guess)
        keep(await addMarker(m, guess, { color: g.color, label: (g.name || '?').slice(0, 1).toUpperCase(), title: guessTitle(label, g) }))
        keep(await addGuessLine(m, guess, answer))
      }
    }
    if (s.active && turn === drawing && points.length) await fitTo(m, points, { padding: padding(), fillHeight: phoneMap.value })
    return
  }
  const loc = ch.locations[tab]
  if (!loc) return
  const answer = { lat: loc.lat, lng: loc.lng }
  const points = [answer]
  keep(await addMarker(m, answer, { color: COLORS.answer, title: `Round ${tab + 1}` }))
  for (const p of ch.standings) {
    const g = p.rounds[tab]
    if (!g || g.timedOut) continue
    const guess = { lat: g.lat, lng: g.lng }
    points.push(guess)
    keep(await addMarker(m, guess, { color: p.color, label: (p.name || '?').slice(0, 1).toUpperCase(), title: p.name }))
    keep(await addGuessLine(m, guess, answer))
  }
  if (s.active && turn === drawing) await fitTo(m, points, { padding: padding(), fillHeight: phoneMap.value })
}

async function showMap() {
  if (session || !el.value) return
  // Top right, with the Map / Satellite switch to its left.
  // No Street View figure on the phone map: the screen is too small to explore from.
  // The phone map is tall: it never zooms out so far that grey shows above and below the world.
  const fillZoom = Math.ceil(Math.log2(el.value.clientHeight / 256) * 100) / 100
  session = await takeMap(el.value, phoneMap.value ? { minZoom: Math.max(1, fillZoom) } : explore('RIGHT_TOP'))
  session.watchStreetView((open) => (exploring.value = open))
  map = session.map
  if (session.active) mapType.value?.apply()
  await draw()
}
function hideMap() {
  session?.release()
  session = map = null
  drawn = []
  exploring.value = false
}
onMounted(() => withMap.value && showMap())
onBeforeUnmount(hideMap)
// Switching to or from the phone map, or resizing past a phone's size,
// moves the map to its new place, or lets it go.
watch([withMap, phoneMap], async () => {
  hideMap()
  if (!withMap.value) return
  await nextTick()
  await showMap()
})
// Live: redraw when another player finishes or a different round is picked.
watch(() => [shownRound.value, ch.standings.length], draw)

// Streaks and badges: your finished game, a win once it has closed, and on a daily everyone's streak as it was that day.
const player = usePlayerStore()
/** Streaks as they are now, of those whose result has none saved with it. */
const liveStreaks = ref({})
/** A player's streak up to this daily's day, which later days never change. */
const streakOf = (p) => p.streak ?? streakOn(liveStreaks.value[p.id], ch.daily)
/** Which of the day's games this is, if it's one: each has its own streak. */
const track = computed(() => trackOfCode(ch.code))
/** When you played it, for the date on badges: when you finished, or when it closed if you never opened the leaderboard before that. */
const playedAt = computed(() => ch.myResult?.finishedAt ?? (ch.closed ? ch.closesAt : undefined))
const meDone = computed(() => ch.standings.some((p) => p.id === ch.uid))
watch(meDone, (done) => {
  if (done) player.recordGame({ code: ch.code, rounds: ch.myRounds, total: ch.myResult.total ?? 0, locations: ch.locations, daily: ch.daily, track: track.value, playedAt: playedAt.value, streakSaved: Boolean(ch.myResult.streak) })
}, { immediate: true })
watch(() => ch.closed && ch.standings.length, (count) => {
  if (count) player.recordBoard(ch.code, { closed: true, players: count, myPlace: finalRanking(ch.standings).find((p) => p.id === ch.uid)?.place, playedAt: playedAt.value })
}, { immediate: true })
// A result arrives a moment before its streak does, and some were saved without one, so those are followed until they have it.
watch(() => (ch.isDaily ? ch.standings.filter((p) => !p.streak).map((p) => p.id).sort().join() : ''), (ids, _, onCleanup) => {
  if (ids) onCleanup(player.watchStreaks(ids.split(','), track.value, (id, saved) => (liveStreaks.value = { ...liveStreaks.value, [id]: saved })))
}, { immediate: true })

/** Ten or more players on the board: the phone page closes up its header to fit more of them. */
const crowded = computed(() => ch.standings.length + (ch.closed ? 0 : ch.stillPlaying.length) >= 10)
</script>

<template>
  <!-- A phone's map: full screen between the tabs and a key of whose pin is whose. -->
  <div v-if="phoneMap" class="flex h-full flex-col bg-paper">
    <div class="flex flex-none flex-col gap-4 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
      <PhoneViewSwitch v-model="phoneView" />
      <RoundTabs v-model="shownRound" :rounds="ch.locations.length" />
    </div>
    <div class="relative min-h-0 flex-1">
      <div ref="el" class="absolute inset-0"></div>
      <MapTypeSwitch ref="mapType" initial="hybrid" :get-map="getMap" />
    </div>
    <div
      data-testid="pin-key"
      class="flex flex-none flex-wrap justify-center gap-x-3 gap-y-1 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-[0.85rem]"
    >
      <span class="inline-flex items-center gap-1"><span :class="[ui.dot, 'flex-none']" :style="{ background: COLORS.answer }"></span>Answer</span>
      <span v-for="p in pinKey" :key="p.id" class="inline-flex min-w-0 items-center gap-1">
        <span :class="[ui.dot, 'flex-none']" :style="{ background: p.color }"></span>
        <PlayerBadge :name="p.name" :photo-u-r-l="p.photoURL" />
      </span>
    </div>
  </div>
  <Confetti v-if="confetti" @done="confetti = false" />
  <div v-if="!phoneMap" :class="withMap ? ui.result : 'h-full bg-paper'">
    <div v-if="withMap" ref="el" :class="ui.resultMap"></div>
    <MapTypeSwitch v-if="withMap" v-show="!exploring" ref="mapType" initial="hybrid" :get-map="getMap" :get-card="() => card" />
    <section
      v-show="!exploring"
      ref="card"
      :class="
        withMap
          ? [ui.resultPanel, 'max-h-[calc(100dvh_-_5.5rem_-_env(safe-area-inset-top))] overflow-auto lg:top-6 lg:max-h-[calc(100vh-48px)] lg:bottom-auto lg:left-6 lg:translate-x-0', twoColumns && 'w-[680px]!']
          : 'relative mx-auto flex h-full w-full max-w-[460px] flex-col overflow-y-auto px-[max(1rem,env(safe-area-inset-left))] pt-[max(0.75rem,env(safe-area-inset-top))] text-center'
      "
    >
      <!-- On a phone the info button sits beside the Leaderboard / Map switch, which stays where the Map view has it. -->
      <div
        :class="
          withMap
            ? 'contents'
            : ['relative min-h-9 [&>button]:top-0.5 [&>button]:right-0', crowded ? 'mb-2' : 'mb-8']
        "
      >
        <PhoneViewSwitch v-if="compact && ch.standings.length" v-model="phoneView" />
        <ScoringInfo :settings="ch.settings" family wide />
      </div>
      <p v-if="ch.name" class="px-6 text-[1.1rem] font-bold wrap-anywhere">{{ ch.name }}<span v-if="ch.creator" class="text-[0.85rem] font-normal text-[#6b7280]"> · {{ ch.creator }}</span></p>
      <p v-else-if="ch.creator" :class="[ui.muted, ui.small, 'px-6']">{{ ch.creator }}</p>
      <p :class="ui.big">{{ ch.closed ? 'Final standings' : 'Leaderboard' }}</p>
      <p v-if="topScore" role="status" class="-mt-1 mb-1 font-bold text-brand">🎉 You took the top score!</p>
      <p :class="[ui.muted, ui.small, ui.para]">
        {{ MOVEMENTS[ch.settings.movement] }} ·
        <template v-if="ch.closed">This challenge has closed.</template>
        <template v-else>
          {{ ch.dayOver ? 'Final' : 'Closes' }} in {{ closesIn }}
          <template v-if="ch.stillPlaying.length"> · {{ ch.stillPlaying.length }} still playing</template>
        </template>
      </p>

      <p v-if="ch.cutOff" :class="[ui.small, ui.para]">You hadn't finished by midnight, so this one doesn't count.</p>

      <RoundTabs v-if="ch.standings.length" v-model="shownRound" :rounds="ch.locations.length" class="mt-1" />

      <div v-if="ch.standings.length" :class="[ui.table, 'grid', twoColumns && 'grid-cols-2 gap-x-6 [&_td]:py-0.5']">
        <table v-for="(part, i) in parts" :key="i" class="w-full self-start">
          <tr
            v-for="p in part"
            :key="p.id"
            :class="{ 'font-extrabold': p.id === ch.uid, 'bg-[#fef3c7]': !showsFinal && p.winner, 'h-10': twoLines }"
          >
            <td :class="[ui.td, 'w-7 pr-1.5 pl-1']">{{ wins(p) ? '🏆' : p.place ? `${p.place}.` : '' }}</td>
            <!-- Takes the room the numbers leave: a long name shortens, beside its dot. -->
            <td :class="[ui.td, 'w-full max-w-0']">
              <span class="flex min-w-0 items-center gap-1">
                <span data-testid="dot" :class="[ui.dot, 'flex-none']" :style="{ background: p.color }"></span>
                <PlayerBadge :name="p.name" :photo-u-r-l="p.photoURL" />
                <span v-if="ch.isDaily && streakOf(p) >= 2" class="flex-none text-[0.8rem]" :title="`${streakOf(p)} days in a row`">🔥{{ streakOf(p) }}</span>
              </span>
            </td>
            <template v-if="showsFinal">
              <td :class="[ui.tdNum, 'pr-1']">{{ p.total.toLocaleString() }}</td>
            </template>
            <template v-else>
              <td data-testid="distance" :class="[ui.muted, ui.small, 'py-1 pr-2 pl-1 text-right whitespace-nowrap']">
                <template v-if="!p.round">didn't play</template>
                <template v-else-if="p.round.timedOut">timed out</template>
                <template v-else>{{ formatDistance(p.round.distanceKm ?? 0) }}</template>
                <template v-if="hasSum(p.round)"><br /><SpeedScore :round="p.round" short /></template>
              </td>
              <td :class="[ui.tdNum, 'pr-1 whitespace-nowrap']">
                {{ p.score == null ? '—' : p.score.toLocaleString() }}
                <!-- On a small phone the final place goes under the score, to leave names room. -->
                <span :class="[ui.muted, ui.small, 'font-normal max-[379px]:block', twoLines && 'block']">({{ ordinal(p.finalPlace) }})</span>
              </td>
            </template>
          </tr>
        </table>
      </div>
      <p v-if="ch.standings.length && !showsFinal" :class="[ui.muted, ui.small, '-mt-3 mb-3']">Final place in brackets.</p>
      <p v-if="!ch.standings.length" :class="[ui.muted, ui.para]">Nobody finished this challenge.</p>

      <div v-if="ch.stillPlaying.length && !ch.closed" class="mb-[0.8rem]">
        <p :class="[ui.muted, ui.small]">Still playing:</p>
        <div data-testid="still-playing" class="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[0.9rem]">
          <PlayerBadge v-for="p in ch.stillPlaying" :key="p.id" :name="p.name" :photo-u-r-l="p.photoURL" />
        </div>
      </div>

      <details v-if="ch.myRounds.length" :class="[ui.small, 'mb-2']">
        <summary class="cursor-pointer">How your score adds up</summary>
        <RoundBreakdown :rounds="ch.myRounds" :settings="ch.settings" />
      </details>
      <details v-if="!ch.closed" :class="ui.small">
        <summary class="cursor-pointer">Share this challenge</summary>
        <ShareBox />
      </details>
      <!--
        On a phone the buttons sit at the very bottom of the screen, just above
        the home bar where there is one: a short list's spare room goes above
        them, and a long list scrolls behind them.
      -->
      <div v-if="!withMap" class="flex-1"></div>
      <!-- A taller card covers more of the map, so its points are fitted again. -->
      <NextDailyCard v-if="ch.myResult && !ch.isDaily" :class="withMap ? 'mt-4' : 'mt-3'" @toggle="draw" />
      <!-- Side by side; the smallest phones get less padding so both fit. -->
      <div
        data-testid="board-buttons"
        :class="[
          ui.row,
          'flex-wrap',
          withMap ? 'mt-4' : 'sticky bottom-0 bg-paper pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
        ]"
      >
        <ShareResultButton :class="[ui.btnPrimary, 'max-[359px]:px-3']" />
        <button :class="[ui.btn, 'max-[359px]:px-3']" @click="ch.close()">{{ leaveLabel }}</button>
      </div>
    </section>
  </div>
</template>
