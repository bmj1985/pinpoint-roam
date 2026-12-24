import { ref } from 'vue'

/** Whether the window is at least this wide, kept up to date. */
function atLeast(width) {
  const query = window.matchMedia(`(min-width: ${width}px)`)
  const matches = ref(query.matches)
  query.addEventListener('change', (e) => (matches.value = e.matches))
  return matches
}

/** Computers, where cards get their columns. Keep it in step with Tailwind's `lg:`. */
export const roomy = atLeast(1024)
/** Wide enough for a leaderboard in two columns with the map still in view beside it. */
export const wide = atLeast(1400)
