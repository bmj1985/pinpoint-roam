import { ref } from 'vue'

/**
 * True on phones: narrow portrait screens or short landscape ones. The game
 * then folds the guess map into a button and slims down the controls.
 * Keep the query in step with the `compact:` variant in style.css.
 */
const query = window.matchMedia('(max-width: 639px), (max-height: 500px)')
export const compact = ref(query.matches)
query.addEventListener('change', (e) => {
  compact.value = e.matches
})
