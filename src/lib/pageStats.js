import { addDays } from './adminStats'
import { database, getDb } from './firebase'
import { PAGES } from './pageNames'
import { ENTRY } from './pageViews'
import { dayOf } from './usage'

/** Turns the saved page views (pageViews.js) into "Where players go" on the admin page. */

/** Older days than this are removed. */
export const KEEP_DAYS = 90
/** The longest span the section shows, and so how far back it reads. */
export const VIEW_SPANS = [7, 30]
/** The first day of a span of `days` up to today. */
export const firstDay = (days, now = Date.now()) => addDays(dayOf(now), 1 - days)

/** The button on the daily's card (NextDailyCard.vue), apart from the ordinary Home button. */
const VIA_CARD = 'Home via daily card'
const NEXT = ['Home', VIA_CARD, 'Single player', 'Another page', 'Closed the game']
const nextOf = (view) => {
  if (!view || view.from === ENTRY) return 'Closed the game' // no further page, or not until another visit
  if (view.card) return VIA_CARD
  return { '/': 'Home', '/single': 'Single player' }[view.path] ?? 'Another page'
}

const KINDS = [
  ['Challenges someone else created', (v) => v.path === '/c/:code/leaderboard' && v.invited],
  ['Challenges they created', (v) => v.path === '/c/:code/leaderboard' && !v.invited],
  ["Today's daily", (v) => v.path === '/daily/leaderboard'],
]
/** The leaderboard straight after playing; from anywhere else it's only being looked at again. */
const justFinished = (v) => /\/leaderboard$/.test(v.path) && /\/play$/.test(v.from)

/**
 * `pages`: how often each page was opened, and by how many players.
 * `after`: per kind of challenge, where players went from its leaderboard once they had finished.
 */
export function wherePlayersGo(data, days, now = Date.now()) {
  const first = firstDay(days, now)
  const byPlayer = new Map()
  for (const [day, players] of Object.entries(data ?? {}))
    for (const [uid, views] of Object.entries(players))
      byPlayer.set(uid, [...(byPlayer.get(uid) ?? []), ...Object.values(views).map((v) => ({ ...v, day, uid }))])

  const shown = []
  for (const views of byPlayer.values()) {
    views.sort((a, b) => a.at - b.at)
    views.forEach((v, i) => {
      if (v.day < first) return
      // Skips pages opened meanwhile in another tab, which came from somewhere else.
      shown.push({ ...v, next: nextOf(views.slice(i + 1).find((n) => n.from === v.path || n.from === ENTRY)) })
    })
  }
  const players = (views) => new Set(views.map((v) => v.uid)).size
  const finishes = shown.filter(justFinished)
  return {
    players: players(shown),
    pages: Object.entries(PAGES).map(([path, label]) => {
      const views = shown.filter((v) => v.path === path)
      return { path, label, opened: views.length, players: players(views) }
    }),
    after: KINDS.map(([title, is]) => ({ title, games: finishes.filter(is) }))
      .filter(({ games }) => games.length)
      .map(({ title, games }) => ({
        title, games: games.length, rows: NEXT.map((label) => ({ label, value: games.filter((v) => v.next === label).length })),
      })),
  }
}

/**
 * Removes the days older than KEEP_DAYS, whole days at a time. There's no
 * server to do it, so the admin page does each time it loads; the database
 * lets only the owner. If it fails, the next time does it.
 */
export async function removeOldViews(now = Date.now()) {
  try {
    const { endAt, get, orderByKey, query, ref, update } = database
    const list = ref(getDb(), 'pageViews')
    const old = (await get(query(list, orderByKey(), endAt(addDays(dayOf(now), -KEEP_DAYS))))).val()
    if (old) await update(list, Object.fromEntries(Object.keys(old).map((day) => [day, null])))
  } catch {}
}
