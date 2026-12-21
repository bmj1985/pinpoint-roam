import { watch } from 'vue'

/**
 * An app on a phone's home screen can stay open for days, with no reload
 * button. So on coming back to it after a while, this asks the site which
 * version is live and loads it, but only on the menu, never during a game.
 */

/** How long away, in ms, before coming back checks for a new version. */
export const AWAY = 10 * 60_000

const MENUS = ['challenges', 'single']

/** The game's own script in a page's HTML. Each version's has its own name. */
export const scriptIn = (html) => html.match(/\/assets\/index-[\w-]+\.js/)?.[0] ?? null

const livePage = async () => (await fetch('/?new-version-check', { cache: 'no-store' })).text()

/** `running` is this page's own script, or null on the dev server, where there's nothing to check. */
export function watchForNewVersion({
  running, route, doc = document, reload = () => window.location.reload(), now = Date.now, fetchPage = livePage,
}) {
  if (!running) return
  let leftAt = null
  let outdated = false
  const update = () => {
    if (!outdated || !MENUS.includes(route.value.page)) return
    outdated = false
    reload()
  }
  doc.addEventListener('visibilitychange', async () => {
    if (doc.visibilityState === 'hidden') return void (leftAt = now())
    if (leftAt === null || now() - leftAt < AWAY) return
    leftAt = null
    // With no internet, or a wifi sign-in page in the way, there's no script to compare.
    const live = scriptIn(await fetchPage().catch(() => ''))
    outdated = Boolean(live) && live !== running
    update()
  })
  // Runs after the Back button's "Exit this game?", so staying in the game counts as staying.
  watch(route, update)
}
