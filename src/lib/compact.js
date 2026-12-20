import { ref } from 'vue'
import { PHONE_QUERY } from './screens'

/**
 * True on phones: narrow portrait screens or short landscape ones. The game
 * then folds the guess map into a button and slims down the controls.
 * Keep the query in step with the `compact:` variant in style.css.
 */
const query = window.matchMedia(PHONE_QUERY)
export const compact = ref(query.matches)
query.addEventListener('change', (e) => {
  compact.value = e.matches
})
