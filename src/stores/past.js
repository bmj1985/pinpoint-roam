import { defineStore } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import { currentUser, database, getDb } from '../lib/firebase'
import { THE_DAILY } from '../lib/daily'
import { useHiddenStore } from './hidden'
import { allTime, inMyGames, pastEntries, pastRow } from '../lib/pastChallenges'

const PAGE = 20

/**
 * The Past challenges page: closed challenges, read once each a visit, as they
 * no longer change. What's picked stays while a leaderboard is open, so going
 * back finds the same list. No screen here loads a map.
 */
export const usePastStore = defineStore('past', () => {
  const tab = ref('past') // 'past' | 'all-time'
  const filter = ref('all') // on the Past tab: 'all' | 'daily' | 'mine'
  const group = ref('daily') // on the All-time tab: 'daily' | 'mine'
  const limit = ref(PAGE)
  const mine = ref(null)
  const now = ref(Date.now())
  const failed = ref(false)
  const read = reactive({}) // challenges by code; null for a daily nobody opened

  const hidden = useHiddenStore()
  const uid = computed(() => currentUser.value?.uid ?? '')
  const entries = computed(() => pastEntries(mine.value, now.value))
  const picked = computed(() => entries.value.filter((e) =>
    !hidden.codes[e.code] && (filter.value === 'all' || e.daily === (filter.value === 'daily'))))
  /** As many as the limit, and the rest of the last one's day's dailies, so "Show more" never splits them. */
  const page = computed(() => {
    const last = picked.value[limit.value - 1]?.day
    return picked.value.filter((e, i) => i < limit.value || (e.daily && e.day === last))
  })
  const more = computed(() => picked.value.length > page.value.length)
  /** Each with its `batch`: 0 for the first ones, 1 for those the first "Show more" added, and so on. A day's dailies are all in one. */
  const rows = computed(() => page.value
    .map(({ code, day, daily }, i) => ({ batch: Math.floor((daily ? page.value.findIndex((e) => e.day === day) : i) / PAGE), row: read[code] && pastRow(code, read[code], uid.value) }))
    .filter(({ row }) => row)
    .map(({ batch, row }) => ({ ...row, batch })))

  // The Daily's board has everyone; the other only games the player was in. The other daily tracks count on neither, so playing
  // three dailies a day doesn't get anyone ranked sooner.
  const counted = computed(() => entries.value.filter((e) => (group.value === 'daily' ? e.track === THE_DAILY : !e.daily)))
  const standings = computed(() => {
    const games = counted.value.map(({ code }) => read[code])
    return allTime(group.value === 'daily' ? games : inMyGames(games, uid.value))
  })

  const needed = computed(() => (tab.value === 'past' ? page.value : counted.value).map((e) => e.code))
  const loading = computed(() => !failed.value && (!mine.value || !hidden.loaded || needed.value.some((code) => !(code in read))))

  const fetchOne = async (path) => (await database.get(database.ref(getDb(), path))).val()
  const asked = new Set()

  /** Reads the challenges on screen that haven't been read yet. */
  async function load() {
    if (!mine.value) return
    const codes = needed.value.filter((code) => !asked.has(code))
    codes.forEach((code) => asked.add(code))
    const user = uid.value
    try {
      await Promise.all(codes.map(async (code) => {
        const c = await fetchOne(`challenges/${code}`)
        if (uid.value === user) read[code] = c
      }))
    } catch {
      codes.forEach((code) => code in read || asked.delete(code))
      failed.value = true
    }
  }

  /** Called each time the page opens: a challenge may have closed, or been joined, since. */
  async function open() {
    const user = uid.value
    if (!user) return
    now.value = Date.now()
    failed.value = false
    try {
      const list = (await fetchOne(`myChallenges/${user}`)) ?? {}
      if (uid.value !== user) return
      mine.value = list
      await load()
    } catch {
      failed.value = true
    }
  }

  /** Drops a challenge that was just deleted. */
  function forget(code) {
    const { [code]: _, ...rest } = mine.value ?? {}
    mine.value = rest
    delete read[code]
  }

  watch(needed, load)
  // A page of dailies nobody finished shows nothing: go on to the next.
  watch([loading, rows], () => {
    if (tab.value === 'past' && !loading.value && !failed.value && !rows.value.length && more.value) limit.value += PAGE
  })
  watch(filter, () => (limit.value = PAGE))
  watch(uid, () => {
    mine.value = null
    asked.clear()
    for (const code of Object.keys(read)) delete read[code]
    limit.value = PAGE
    open()
  })

  return { tab, filter, group, rows, more, standings, loading, failed, uid, open, forget, showMore: () => (limit.value += PAGE) }
})
