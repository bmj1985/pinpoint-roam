// @vitest-environment happy-dom
import { nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { CHECK_EVERY, IDLE, keepDraft, latestVersion, PATIENCE, RETRY, scriptIn, SETTLE, watchForNewVersion } from '../../src/lib/newVersion'

const page = (script) => `<!doctype html><script type="module" crossorigin src="${script}"></script>`
const OLD = '/assets/index-Ab_1-x.js'
const NEW = '/assets/index-Zz_2-y.js'
/** The site's answer: its page, and how long that has been up. */
const up = (html, upFor = SETTLE) => ({ html, upFor })

test('finds the script a page runs', () => {
  expect(scriptIn(page(OLD))).toBe(OLD)
  expect(scriptIn('<h1>Sign in to the hotel wifi</h1>')).toBe(null)
})

test('a game starts straight away with nothing to check, as on the dev server', async () => {
  await latestVersion()
})

describe('with the game open', () => {
  let doc, free, reload, served, stop, dialog
  const settle = () => vi.advanceTimersByTimeAsync(0)
  const show = async (state) => { doc.visibilityState = state; doc.dispatchEvent(new Event('visibilitychange')); await settle() }
  const away = async (ms) => { await show('hidden'); await vi.advanceTimersByTimeAsync(ms); await show('visible') }
  const start = (running = OLD) => (stop = watchForNewVersion({ running, free, doc, reload, fetchPage: () => served() }))
  /** Whether a game got to start. */
  const press = async (drafts) => {
    const started = vi.fn()
    latestVersion(drafts).then(started)
    await settle()
    return started
  }

  beforeEach(() => {
    vi.useFakeTimers()
    sessionStorage.clear()
    dialog = null
    doc = Object.assign(new EventTarget(), { visibilityState: 'visible', querySelector: () => dialog })
    free = ref(true)
    reload = vi.fn()
    served = vi.fn(async () => up(page(NEW)))
  })
  afterEach(() => {
    stop?.()
    vi.useRealTimers()
  })

  test('coming back after a while loads a new version', async () => {
    start()
    await away(CHECK_EVERY)
    expect(reload).toHaveBeenCalledTimes(1)
  })
  test('coming back soon asks nothing', async () => {
    start()
    await away(CHECK_EVERY - 1)
    expect(served).not.toHaveBeenCalled()
  })
  test('left on screen with nobody using it, it finds a new version by itself', async () => {
    start()
    await vi.advanceTimersByTimeAsync(CHECK_EVERY)
    expect(reload).toHaveBeenCalledTimes(1)
  })
  test('someone using the page is left alone until they stop', async () => {
    start()
    await vi.advanceTimersByTimeAsync(CHECK_EVERY - 1)
    doc.dispatchEvent(new Event('pointerdown'))
    await vi.advanceTimersByTimeAsync(IDLE)
    expect(served).toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(IDLE)
    expect(reload).toHaveBeenCalledTimes(1)
  })
  test('an open window is never closed by a reload', async () => {
    dialog = {}
    start()
    await vi.advanceTimersByTimeAsync(CHECK_EVERY * 2)
    expect(reload).not.toHaveBeenCalled()
  })
  test('a game is never interrupted, and the reload comes when it ends', async () => {
    free.value = false
    start()
    await vi.advanceTimersByTimeAsync(CHECK_EVERY)
    await away(CHECK_EVERY)
    expect(served).not.toHaveBeenCalled()
    free.value = true
    await settle()
    expect(reload).toHaveBeenCalledTimes(1)
  })
  test('a game that starts while the answer is on its way is not interrupted', async () => {
    let answer
    served = () => new Promise((done) => (answer = done))
    start()
    await away(CHECK_EVERY)
    free.value = false
    answer(up(page(NEW)))
    await settle()
    expect(reload).not.toHaveBeenCalled()
  })
  test('choosing to stay in a game after Back does not reload', async () => {
    free.value = false
    start()
    await vi.advanceTimersByTimeAsync(CHECK_EVERY)
    free.value = true // Back was pressed…
    free.value = false // …and "Exit this game?" was cancelled
    await nextTick()
    expect(served).not.toHaveBeenCalled()
  })
  test('with no signal on coming back, it asks again soon', async () => {
    const online = served
    served = async () => { throw new TypeError('Failed to fetch') }
    start()
    await away(CHECK_EVERY)
    expect(reload).not.toHaveBeenCalled()
    served = online
    await vi.advanceTimersByTimeAsync(IDLE)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  test('starting a game with a new version out reloads instead, and says why', async () => {
    start()
    expect(await press()).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem('pinpoint-roam:updated-at-start')).toBe('true')
  })
  test.each([
    ['the same version', async () => up(page(OLD))],
    ['a page that is not the game', async () => up('<h1>Hotel wifi</h1>')],
    ['no internet', async () => { throw new TypeError('Failed to fetch') }],
  ])('a game starts with %s', async (_, answer) => {
    served = answer
    start()
    expect(await press()).toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })
  test('a slow answer holds a game up only so long', async () => {
    served = () => new Promise(() => {})
    start()
    const started = await press()
    expect(started).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(PATIENCE)
    expect(started).toHaveBeenCalled()
  })
  test.each([['just now', 0, SETTLE], ['a minute ago', 60_000, SETTLE - 60_000], ['at a time the site does not give', NaN, SETTLE]])(
    'a version published %s waits, and games start meanwhile', async (_, upFor, wait) => {
      served = async () => up(page(NEW), upFor)
      start()
      expect(await press()).toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(wait - 1)
      expect(await press()).toHaveBeenCalled() // still the same answer, which doesn't start the wait again
      expect(reload).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(await press()).not.toHaveBeenCalled()
      expect(reload).toHaveBeenCalledTimes(1)
    })
  test('found while nobody is using the page, a version just published is loaded once it has settled', async () => {
    served = vi.fn(async () => up(page(NEW), 0))
    start()
    await vi.advanceTimersByTimeAsync(CHECK_EVERY)
    expect(reload).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2 * IDLE)
    expect(reload).toHaveBeenCalledTimes(1)
  })
  test('a reload that brings the old version back is not repeated, so games can still start', async () => {
    start()
    await press()
    stop()
    start() // the page after the reload, still the old version
    expect(await press()).toHaveBeenCalled()
    expect(reload).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(RETRY)
    expect(reload).toHaveBeenCalledTimes(2)
  })
  test("what's filled in is kept, once", async () => {
    const drop = keepDraft('challenge', () => ({ rounds: 3 }))
    start()
    await press({ single: { rounds: 10 } })
    drop()
    vi.resetModules()
    const { takeDraft } = await import('../../src/lib/newVersion') // the page after the reload
    expect(takeDraft('challenge')).toEqual({ rounds: 3 })
    expect(takeDraft('challenge')).toBe(null)
    expect(takeDraft('single')).toEqual({ rounds: 10 })
  })
  test('does nothing on the dev server, whose script never changes its name', async () => {
    start(null)
    await away(CHECK_EVERY)
    expect(served).not.toHaveBeenCalled()
  })
})
