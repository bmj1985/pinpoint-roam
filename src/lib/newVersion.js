import { ref, watch } from 'vue'

/**
 * Gets copies of the game that are already open onto a new version. A copy
 * can stay open for days, and an old one may score by old rules. So while
 * it's between games it asks the site now and then which version is live, and
 * before any game starts it asks once more. A new one is loaded by reloading
 * the page, never while a game is being played.
 */

/** How often to ask, in ms. */
export const CHECK_EVERY = 5 * 60_000
/** How long without a touch or a key before the page reloads by itself, in ms. */
export const IDLE = 60_000
/** How long the start of a game waits for the answer, in ms. */
export const PATIENCE = 2_000
/**
 * How long a new version must have been up before it's loaded, in ms. The page
 * can be up some seconds before the last of its scripts, and a browser that
 * asked for a missing one could go on remembering that it's missing.
 */
export const SETTLE = 90_000
/** How long before trying again, in ms, when the reload brought back the old version. */
export const RETRY = 10 * 60_000

const TRIED = 'pinpoint-roam:new-version'
const DRAFTS = 'pinpoint-roam:drafts'
const PRESSED = 'pinpoint-roam:updated-at-start'

/** The game's own script in a page's HTML. Each version's has its own name. */
export const scriptIn = (html) => html.match(/\/assets\/index-[\w-]+\.js/)?.[0] ?? null

/** The live page, and how long it's been up, in ms, by the site's own clock (NaN if it doesn't say). */
async function livePage() {
  const answer = await fetch('/?new-version-check', { cache: 'no-store' })
  const time = (header) => Date.parse(answer.headers.get(header))
  return { html: await answer.text(), upFor: time('date') - time('last-modified') }
}

/** What this tab keeps through a reload. With storage off there's nothing. */
function take(key) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key))
    sessionStorage.removeItem(key)
    return value
  } catch {
    return null
  }
}

let kept // the drafts from before the reload, by name
const drafts = new Map()
/** Keeps what's been filled in through a reload for a new version: `read` gives it as plain values. Returns a function that stops. */
export function keepDraft(name, read) {
  drafts.set(name, read)
  return () => drafts.get(name) === read && drafts.delete(name)
}
/** The draft from before the reload, once, or null. */
export function takeDraft(name) {
  kept ??= take(DRAFTS) ?? {}
  const draft = kept[name] ?? null
  delete kept[name]
  return draft
}

/** Whether the page has just reloaded instead of doing what was pressed (see UpdateNote.vue). */
export const updatedAtStart = ref(take(PRESSED) === true)

let check = async () => false // whether there's a new version to load
let load = () => {}

/**
 * Call before starting a game. With a new version out it reloads the page and
 * never returns, so the game starts in the new one, once pressed again. In the
 * version's first moments (SETTLE) the game starts in the old one instead.
 */
export async function latestVersion(extraDrafts = {}) {
  let timer
  const tooLong = new Promise((done) => (timer = setTimeout(done, PATIENCE, false)))
  const outdated = await Promise.race([check(), tooLong])
  clearTimeout(timer)
  if (!outdated) return
  load({ pressed: true, extraDrafts })
  await new Promise(() => {})
}

/**
 * Starts watching. `running` is this page's own script, or null on the dev
 * server, where there's nothing to check. `free` is a ref: whether the page
 * could reload now without interrupting anything. Returns a function that stops.
 */
export function watchForNewVersion({
  running, free, doc = document, reload = () => window.location.reload(), now = Date.now, fetchPage = livePage,
}) {
  if (!running) return () => {}
  let checkedAt = now()
  let touchedAt = now()
  let live = running
  let settledAt = 0 // when `live` can be loaded

  /** Whether a reload would help. One that brought the old version back isn't tried again for a while. */
  function outdated() {
    if (live === running || now() < settledAt) return false
    try {
      const tried = JSON.parse(sessionStorage.getItem(TRIED))
      return tried?.script !== live || now() - tried.at >= RETRY
    } catch {
      return false // with storage off there'd be no telling, and it could go on reloading
    }
  }

  check = async () => {
    // With no internet, or a wifi sign-in page in the way, there's no script to compare: asked again next time.
    const { html, upFor } = await fetchPage().catch(() => ({ html: '' }))
    const found = scriptIn(html)
    if (found) {
      const settles = now() + Math.max(0, SETTLE - Math.max(0, upFor || 0))
      settledAt = found === live ? Math.min(settledAt, settles) : settles
      live = found
      checkedAt = now()
    }
    return outdated()
  }

  load = ({ pressed = false, extraDrafts = {} } = {}) => {
    try {
      sessionStorage.setItem(TRIED, JSON.stringify({ script: live, at: now() }))
      const all = Object.fromEntries([...drafts].map(([name, read]) => [name, read()]))
      sessionStorage.setItem(DRAFTS, JSON.stringify({ ...all, ...extraDrafts }))
      if (pressed) sessionStorage.setItem(PRESSED, 'true')
    } catch {}
    reload()
  }

  const canReload = () => free.value && doc.visibilityState === 'visible' && !doc.querySelector('dialog[open]')
  async function look({ idle = false } = {}) {
    if (!canReload()) return
    if (now() - checkedAt >= CHECK_EVERY) await check()
    if (outdated() && canReload() && (!idle || now() - touchedAt >= IDLE)) load()
  }

  const onShow = () => look()
  const onTouch = () => (touchedAt = now())
  doc.addEventListener('visibilitychange', onShow)
  for (const event of ['pointerdown', 'keydown', 'wheel']) doc.addEventListener(event, onTouch, { passive: true, capture: true })
  // Nobody has left the game or the page, so only once nobody is using it.
  const timer = setInterval(() => look({ idle: true }), IDLE)
  // Runs after the Back button's "Exit this game?", so staying in the game counts as staying.
  const unwatch = watch(free, () => look())

  return () => {
    doc.removeEventListener('visibilitychange', onShow)
    for (const event of ['pointerdown', 'keydown', 'wheel']) doc.removeEventListener(event, onTouch, { capture: true })
    clearInterval(timer)
    unwatch()
    check = async () => false
    load = () => {}
  }
}
