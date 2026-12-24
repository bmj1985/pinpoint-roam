import { ref } from 'vue'

/** True in windows wide enough for a leaderboard in two columns with the map still in view beside it. */
const query = window.matchMedia('(min-width: 1400px)')
export const wide = ref(query.matches)
query.addEventListener('change', (e) => {
  wide.value = e.matches
})
