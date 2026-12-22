import { defineAsyncComponent } from 'vue'

/** How long to wait before each new try, in ms, when the screens can't be fetched. */
const RETRY_AFTER = [500, 2_000, 5_000]
/** When this tab last reloaded because of that, so it can't go on reloading. */
const RELOADED = 'pinpoint-roam:screens-reload'
const RELOAD_EVERY = 60_000

/**
 * Runs `fetchScreens`, a few more times if it fails. If it never works, the
 * page is probably from before a new version came out, whose files have other
 * names, so it's loaded again: a game in progress carries on after that.
 */
export async function fetchWithRetries(fetchScreens, {
  wait = (ms) => new Promise((done) => setTimeout(done, ms)), reload = () => window.location.reload(), now = Date.now,
} = {}) {
  for (const delay of [...RETRY_AFTER, null]) {
    try {
      return await fetchScreens()
    } catch (e) {
      if (delay !== null) {
        await wait(delay)
        continue
      }
      try {
        if (now() - Number(sessionStorage.getItem(RELOADED) ?? 0) > RELOAD_EVERY) {
          sessionStorage.setItem(RELOADED, String(now()))
          reload()
        }
      } catch {} // with storage off there'd be no telling whether it had been tried
      throw e
    }
  }
}

let loading

/** Fetches the screens past the first one (screens.js), once. */
export function loadScreens() {
  loading ??= fetchWithRetries(() => import('../screens.js'))
  loading.catch(() => (loading = undefined))
  return loading
}

/** One of them by name, to use like any other component. Fetches them if they aren't in yet. */
export const deferred = (name) => defineAsyncComponent(() => loadScreens().then((screens) => screens[name]))
