import { computed, ref } from 'vue'

/**
 * A player's own display choices, kept in this browser: they work signed out,
 * and each device can differ. If the browser won't store them, they last
 * until the page is closed.
 */
const KEY = 'pinpoint-roam:settings'

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {}
  } catch {
    return {}
  }
}
const saved = ref(load())
function save(changes) {
  saved.value = { ...saved.value, ...changes }
  try {
    localStorage.setItem(KEY, JSON.stringify(saved.value))
  } catch {}
}

/** Distances in 'miles' (and feet) or 'km' (and meters). */
export const units = computed({
  get: () => (saved.value.units === 'km' ? 'km' : 'miles'),
  set: (units) => save({ units }),
})
