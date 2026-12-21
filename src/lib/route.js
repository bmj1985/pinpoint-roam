import { computed, ref } from 'vue'

/**
 * Each screen's address: "/" is the Challenge tab ("/challenge", its old
 * address, still opens it), "/single" single player and "/c/CODE" one challenge. "/play/CODE/2" is round 2 of a single player
 * game, which only the browser it's played in can open (see savedGames.js).
 * "/admin" is a separate page (see main.js).
 */
export const CHALLENGES = '/'
export const SINGLE = '/single'
export const BADGES_PAGE = '/badges'
/** Closed challenges and the all-time standings. */
export const PAST = '/past'
export const SETTINGS = '/settings'
export const challengePath = (code) => `/c/${code}`
export const playPath = (code, round) => `/play/${code}/${round}`

/** The page an address stands for, as { page: 'challenges' | 'single' | 'play' | 'challenge', code }. */
export function parseRoute({ pathname, search }) {
  // Links shared before challenges had their own address look like "/?c=CODE".
  const challenge = pathname.match(/^\/c\/([^/]+)\/?$/)?.[1] ?? new URLSearchParams(search).get('c')
  if (challenge) return { page: 'challenge', code: challenge }
  // The round in the address is for show: a game always opens at the round it has reached.
  const game = pathname.match(/^\/play(?:\/([^/]+))?(?:\/[^/]*)?\/?$/)
  if (game) return { page: 'play', code: (game[1] ?? '').toUpperCase() }
  // Any other address shows the Challenge tab.
  if (/^\/badges\/?$/.test(pathname)) return { page: 'badges', code: '' }
  if (/^\/past\/?$/.test(pathname)) return { page: 'past', code: '' }
  if (/^\/settings\/?$/.test(pathname)) return { page: 'settings', code: '' }
  return { page: /^\/single\/?$/.test(pathname) ? 'single' : 'challenges', code: '' }
}

export const route = ref(parseRoute(globalThis.location ?? { pathname: CHALLENGES }))

/** Goes to an address, adding a step for the browser's Back button. */
export function push(path) {
  if (path === window.location.pathname) return replace(path)
  window.history.pushState({ fromApp: true, from: route.value.page }, '', path)
  route.value = parseRoute(window.location)
}

/** Changes the address without adding a step. */
export function replace(path) {
  window.history.replaceState(window.history.state, '', path)
  route.value = parseRoute(window.location)
}

/** The start screen's tab, 'single' or 'family'. Settings opens over the tab it was opened from. */
export const homeTab = computed(() => {
  const { page } = route.value
  const shown = page === 'settings' ? window.history.state?.from : page
  return ['single', 'play'].includes(shown) ? 'single' : 'family'
})

/** The menu each page goes back to. */
export const menuOf = (page) => ({ play: SINGLE })[page] ?? CHALLENGES

/** Leaves a page ('play' or 'challenge') for its menu: a step back if it was opened from there, or straight there from a shared link. */
export function leave(page) {
  if (route.value.page !== page) return
  if (window.history.state?.fromApp) window.history.back()
  else replace(menuOf(page))
}

/** The pages that aren't the home screen, which `leave` can step back to. */
const INNER_PAGES = ['past', 'badges', 'settings', 'challenge']

/** What the button that leaves this page says: "Home" if it goes to the home screen (either tab), "Back" if to another page. */
export const leaveLabel = computed(() => {
  void route.value // the browser's history isn't reactive, but the route changes with it
  return INNER_PAGES.includes(window.history.state?.from) ? 'Back' : 'Home'
})

/** Calls `fn` with the new page after the browser's Back or Forward button. */
export function onBackOrForward(fn) {
  window.addEventListener('popstate', () => {
    route.value = parseRoute(window.location)
    fn(route.value)
  })
}
