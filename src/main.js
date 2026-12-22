import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './style.css'
import App from './App.vue'
import { count } from './lib/usage'
import { loadFirebase } from './lib/firebase'
import { loadScreens } from './lib/deferred'
import { route } from './lib/route'
import { scriptIn, watchForNewVersion } from './lib/newVersion'

const start = (Root) => createApp(Root).use(createPinia()).mount('#app')
/** Runs `fn` once the page has been drawn (or straight away in a tab that isn't showing). */
const oncePainted = (fn) => (document.hidden ? setTimeout(fn) : requestAnimationFrame(() => setTimeout(fn)))
// Firebase is more than half the download, and nothing on screen waits for it.
// Without its settings there is nothing to fetch, and the game says so where it matters.
const fetchFirebase = () => loadFirebase().catch(() => {})

// The stats page is its own download, so players never fetch it.
if (/^\/admin\/?$/.test(window.location.pathname)) {
  fetchFirebase()
  import('./components/admin/AdminPage.vue').then((m) => start(m.default))
} else {
  start(App)
  count({ visits: 1 })
  // Firebase first: it brings today's daily and the challenges. The other screens wait for a click.
  oncePainted(() => fetchFirebase().then(loadScreens).catch(() => {}))
  watchForNewVersion({ running: scriptIn(document.head.innerHTML), route })
}

// Not on the dev server, where it would stay behind for whatever runs on that address next.
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {})
