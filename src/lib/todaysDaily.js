import { computed, onUnmounted, ref } from 'vue'
import { usePlayerStore } from '../stores/player'
import { streakNow } from './badges'
import { DAILY_SETTINGS, dailyCode, dayIn } from './daily'
import { currentUser, database, getDb } from './firebase'
import { hasFinished } from './roundRankings'

/**
 * Today's group daily as it stands for the player, live, while the component
 * using it is on screen. It moves on to the next one by itself at the
 * player's midnight. Only for someone signed in, so the database functions
 * are loaded (see firebase.js).
 */
export function useTodaysDaily() {
  const now = ref(Date.now())
  const today = ref(dayIn())
  /** The saved daily, or null if nobody has opened it yet. */
  const todays = ref(null)
  /** Whether `todays` has been read, so null means there isn't one. */
  const loaded = ref(false)

  let stop
  function watchDay() {
    stop?.()
    loaded.value = false
    stop = database.onValue(database.ref(getDb(), `challenges/${dailyCode(today.value)}`), (snap) => {
      todays.value = snap.val()
      loaded.value = true
    }, () => {})
  }
  watchDay()
  const clock = setInterval(() => {
    now.value = Date.now()
    if (dayIn(now.value) !== today.value) {
      today.value = dayIn(now.value)
      watchDay()
    }
  }, 1000)
  onUnmounted(() => {
    stop()
    clearInterval(clock)
  })

  const mine = computed(() => todays.value?.results?.[currentUser.value?.uid])
  /** Closed already: a daily made before days followed each player's own midnight can close sooner. */
  const closed = computed(() => todays.value?.closesAt <= now.value)
  const done = computed(() => hasFinished(mine.value, DAILY_SETTINGS.rounds))
  const player = usePlayerStore()
  const streak = computed(() => streakNow(player.saved.streak, today.value))

  return { now, today, todays, loaded, mine, closed, done, streak }
}
