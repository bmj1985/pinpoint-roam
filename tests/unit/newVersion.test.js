import { nextTick, ref } from 'vue'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { AWAY, scriptIn, watchForNewVersion } from '../../src/lib/newVersion'

const page = (script) => `<!doctype html><script type="module" crossorigin src="${script}"></script>`
const OLD = '/assets/index-Ab_1-x.js'
const NEW = '/assets/index-Zz_2-y.js'

test('finds the script a page runs', () => {
  expect(scriptIn(page(OLD))).toBe(OLD)
  expect(scriptIn('<h1>Sign in to the hotel wifi</h1>')).toBe(null)
})

describe('coming back to the game', () => {
  let doc, route, reload, now, served
  const settle = async () => { for (let i = 0; i < 10; i++) await nextTick() }
  const show = (state) => { doc.visibilityState = state; doc.dispatchEvent(new Event('visibilitychange')) }
  const away = async (ms) => { show('hidden'); now += ms; show('visible'); await settle() }
  const start = (running = OLD) => watchForNewVersion({ running, route, doc, reload, now: () => now, fetchPage: () => served() })

  beforeEach(() => {
    doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
    route = ref({ page: 'challenges' })
    reload = vi.fn()
    now = 0
    served = vi.fn(async () => page(NEW))
  })

  test('loads a new version on the menu', async () => {
    start()
    await away(AWAY)
    expect(reload).toHaveBeenCalledTimes(1)
  })
  test('does nothing after a short time away', async () => {
    start()
    await away(AWAY - 1)
    expect(served).not.toHaveBeenCalled()
  })
  test.each([
    ['the same version', async () => page(OLD)],
    ['a page that is not the game', async () => '<h1>Hotel wifi</h1>'],
    ['no internet', async () => { throw new TypeError('Failed to fetch') }],
  ])('stays put with %s', async (_, answer) => {
    served = answer
    start()
    await away(AWAY)
    expect(reload).not.toHaveBeenCalled()
  })
  test.each(['play', 'challenge', 'badges'])('never interrupts the %s page, but loads it once back on the menu', async (name) => {
    route.value = { page: name }
    start()
    await away(AWAY)
    expect(reload).not.toHaveBeenCalled()
    route.value = { page: 'single' }
    await settle()
    expect(reload).toHaveBeenCalledTimes(1)
  })
  test('choosing to stay in a game after Back does not reload', async () => {
    route.value = { page: 'play' }
    start()
    await away(AWAY)
    route.value = { page: 'single' } // Back was pressed…
    route.value = { page: 'play' } // …and "Exit this game?" was cancelled
    await settle()
    expect(reload).not.toHaveBeenCalled()
  })
  test('does nothing on the dev server, whose script never changes its name', async () => {
    start(null)
    await away(AWAY)
    expect(served).not.toHaveBeenCalled()
  })
})
