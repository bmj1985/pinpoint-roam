// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('../../src/lib/googleMaps', () => import('../support/googleMaps.js'))

const start = { panoId: '40,-83', lat: 40, lng: -83 }
const viewer = () => document.querySelector('[data-testid=street-view]')
const add = (html) => {
  document.body.insertAdjacentHTML('beforeend', html)
  return document.body.lastElementChild
}
const press = (key, on = viewer(), options = {}) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
  on.dispatchEvent(event)
  return event
}
/** Long enough for the next spot's links to arrive. */
const settle = () => vi.advanceTimersByTimeAsync(60)

let panorama, session, takePanorama
async function play(options = {}) {
  session = await takePanorama(document.body.appendChild(document.createElement('div')), { start, options: { pov: { heading: 10, pitch: 5 } }, ...options })
  panorama = session.panorama
  viewer().innerHTML = '<div class="widget-scene" tabindex="0"></div>'
  await settle()
}
beforeEach(async () => {
  vi.useFakeTimers()
  document.body.innerHTML = ''
  vi.resetModules()
  ;({ takePanorama } = await import('../../src/lib/sharedPanorama'))
  Object.assign(window.testMaps, { linksTake: 50, links: undefined, glide: 0, staleLinks: undefined })
})
afterEach(() => {
  session?.release()
  vi.useRealTimers()
})

describe('every tap moves', () => {
  test('forwards and back, keeping the way you face', async () => {
    await play()
    for (const [key, spot] of [['ArrowUp', '41,-83'], ['w', '42,-83'], ['ArrowDown', '41,-83'], ['s', '40,-83']]) {
      expect(press(key).defaultPrevented).toBe(true)
      expect(panorama.getPano()).toBe(spot) // straight away
      await settle()
    }
    expect(panorama.getPov()).toEqual({ heading: 10, pitch: 5 })
  })
  test("Google doesn't also take the step", async () => {
    await play()
    const google = vi.fn()
    viewer().firstChild.addEventListener('keydown', google)
    press('ArrowUp', viewer().firstChild)
    expect(google).not.toHaveBeenCalled()
  })
  test("a tap before the next links arrive waits for them, so it isn't lost", async () => {
    await play()
    for (let i = 0; i < 3; i++) press('ArrowUp')
    expect(panorama.getPano()).toBe('41,-83')
    await vi.advanceTimersByTimeAsync(200)
    expect(panorama.getPano()).toBe('43,-83')
  })
  test('the link nearest the way you face is taken, never one behind you', async () => {
    window.testMaps.links = () => [{ heading: 300, pano: '1,1' }, { heading: 60, pano: '2,2' }, { heading: 180, pano: '3,3' }]
    await play()
    press('ArrowUp')
    expect(panorama.getPano()).toBe('2,2')
    await settle()
    window.testMaps.links = undefined
  })
  test('a dead end stays put', async () => {
    window.testMaps.links = () => [{ heading: 190, pano: '3,3' }]
    await play()
    press('ArrowUp')
    expect(panorama.getPano()).toBe('40,-83')
  })
  test('holding the key walks at a steady pace, as Google does', async () => {
    await play()
    press('ArrowUp')
    for (let i = 0; i < 40; i++) {
      await vi.advanceTimersByTimeAsync(50)
      press('ArrowUp', viewer(), { repeat: true })
    }
    expect(panorama.getPano()).toBe('43,-83') // 2 seconds: the first step, then one every 0.75 s
  })
  test("a spot that never loads doesn't stop the next tap for good", async () => {
    await play()
    window.testMaps.linksTake = 1e9
    press('ArrowUp')
    await vi.advanceTimersByTimeAsync(2500)
    press('ArrowUp')
    expect(panorama.getPano()).toBe('41,-83') // the only links known are still the first spot's
    window.testMaps.linksTake = 50
    press('ArrowDown')
    await vi.advanceTimersByTimeAsync(2500)
    expect(panorama.getPano()).not.toBe('41,-83')
  })
  describe('while Google glides, and then reports spots already left', () => {
    beforeEach(() => (window.testMaps.glide = 500))
    test.each([80, 250, 500])('taps %i ms apart all count', async (gap) => {
      await play()
      for (let i = 0; i < 8; i++) {
        press('ArrowUp')
        await vi.advanceTimersByTimeAsync(gap)
      }
      await vi.advanceTimersByTimeAsync(3000)
      expect(panorama.getPano()).toBe('48,-83')
    })
    test("the viewer's own links, which can be another spot's just then, aren't used", async () => {
      await play()
      press('ArrowUp')
      window.testMaps.staleLinks = [{ heading: 0, pano: '30,-83' }]
      for (let i = 0; i < 3; i++) {
        await vi.advanceTimersByTimeAsync(100)
        press('ArrowUp')
      }
      await vi.advanceTimersByTimeAsync(3000)
      expect(panorama.getPano()).toBe('44,-83')
    })
    test('going back to the start sticks', async () => {
      await play()
      press('ArrowUp')
      await vi.advanceTimersByTimeAsync(100)
      press('ArrowUp')
      await vi.advanceTimersByTimeAsync(100)
      session.goTo('40,-83')
      await vi.advanceTimersByTimeAsync(3000)
      expect(panorama.getPano()).toBe('40,-83')
    })
    test('a click on the road wins', async () => {
      await play()
      press('ArrowUp')
      await vi.advanceTimersByTimeAsync(100)
      panorama.arrive('7,7') // Google moving the view itself
      await vi.advanceTimersByTimeAsync(100)
      expect(panorama.getPano()).toBe('7,7')
    })
    test('and so does going back over the same road a little later', async () => {
      await play()
      press('ArrowUp')
      await vi.advanceTimersByTimeAsync(2000)
      panorama.arrive('40,-83')
      await vi.advanceTimersByTimeAsync(100)
      expect(panorama.getPano()).toBe('40,-83')
    })
  })
  test("a waiting tap doesn't move the next round", async () => {
    await play()
    press('ArrowUp')
    press('ArrowUp')
    await play({ start: { panoId: '10,10', lat: 10, lng: 10 } })
    await vi.advanceTimersByTimeAsync(500)
    expect(panorama.getPano()).toBe('10,10')
  })
  test('nor one after going back to the start', async () => {
    await play()
    press('ArrowUp')
    press('ArrowUp')
    session.goTo('40,-83')
    await vi.advanceTimersByTimeAsync(500)
    expect(panorama.getPano()).toBe('40,-83')
  })
})

describe('the keys work wherever the last click was', () => {
  test('on a button', async () => {
    await play()
    press('ArrowUp', add('<button>Shrink</button>'))
    expect(panorama.getPano()).toBe('41,-83')
  })
  test('turning goes to Google, which turns for as long as the key is down', async () => {
    await play()
    const heard = vi.fn()
    viewer().firstChild.addEventListener('keydown', (e) => heard(e.key, e.keyCode))
    const button = add('<button>Shrink</button>')
    button.focus()
    press('ArrowLeft', button, { keyCode: 37 })
    expect(heard.mock.calls).toEqual([['ArrowLeft', 37]])
    expect(document.activeElement).toBe(viewer().firstChild) // so it hears the key come up
  })
  test('turning with the view in use is left to Google', async () => {
    await play()
    const heard = vi.fn()
    viewer().firstChild.addEventListener('keydown', heard)
    expect(press('ArrowLeft', viewer().firstChild).defaultPrevented).toBe(false)
    expect(heard).toHaveBeenCalledTimes(1)
  })
  test.each(['<input>', '<select></select>', '<div data-keeps-keys></div>'])('but not in %s', async (html) => {
    await play()
    expect(press('ArrowUp', add(html)).defaultPrevented).toBe(false)
    expect(panorama.getPano()).toBe('40,-83')
  })
  test("nor while the guess map hides the view", async () => {
    await play()
    const button = add('<div data-covers-view><button>Exit full screen</button></div>').firstChild
    press('ArrowUp', button)
    expect(panorama.getPano()).toBe('40,-83')
  })
  test('nor with Ctrl, Cmd or Alt, which are browser shortcuts', async () => {
    await play()
    for (const key of ['ctrlKey', 'metaKey', 'altKey']) press('ArrowUp', viewer(), { [key]: true })
    expect(panorama.getPano()).toBe('40,-83')
  })
  test('nor after the round', async () => {
    await play()
    const { panorama: old } = session
    session.release()
    press('ArrowUp', add('<button>Next round</button>'))
    expect(old.getPano()).toBe('40,-83')
  })
  test('No move rounds can turn but not move', async () => {
    await play({ locked: true })
    const heard = vi.fn()
    viewer().firstChild.addEventListener('keydown', (e) => heard(e.key))
    const button = add('<button>Shrink</button>')
    press('ArrowUp', button)
    press('ArrowUp', viewer().firstChild)
    press('ArrowRight', button)
    expect(panorama.getPano()).toBe('40,-83')
    expect(heard.mock.calls).toEqual([['ArrowRight']])
  })
})

describe('quick clicks and taps on the road', () => {
  const scene = () => viewer().firstChild
  /** Puts the viewer's middle at x 500, with a zoom where a click near the edge is about 60° to the side. */
  async function road(options) {
    await play(options)
    panorama.setPov({ heading: 0, pitch: 0 })
    scene().getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 600 })
    google = vi.fn()
    for (const type of ['pointerup', 'mouseup', 'touchend', 'click', 'dblclick']) scene().addEventListener(type, google)
  }
  let google
  const send = (type, x, on, more) =>
    on.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: 400, pointerId: 1, isPrimary: true, button: 0, bubbles: true, cancelable: true, ...more }))
  const down = (x = 500, on = scene(), more) => send('pointerdown', x, on, more)
  const up = (x = 500, on = scene(), more) => ['pointerup', 'mouseup', 'click'].forEach((type) => send(type, x, on, more))
  function tap(x, on, more) {
    google.mockClear()
    down(x, on, more)
    up(x, on, more)
    return google.mock.calls.length > 0 // whether Google heard it
  }

  test("the first is Google's, which can jump further", async () => {
    await road()
    expect(tap()).toBe(true)
    expect(panorama.getPano()).toBe('40,-83') // Google hasn't gone yet
  })
  test("those after it wait for Google's move, then each step on from there", async () => {
    await road()
    tap()
    expect([tap(), tap()]).toEqual([false, false])
    await vi.advanceTimersByTimeAsync(800)
    panorama.arrive('43,-83')
    await vi.advanceTimersByTimeAsync(300)
    expect(panorama.getPano()).toBe('45,-83')
    expect(tap()).toBe(false)
    expect(panorama.getPano()).toBe('46,-83') // no more waiting
  })
  test("a second click doesn't call off the first, as Google would take it for a double-click", async () => {
    await road()
    const pressed = vi.fn()
    for (const type of ['pointerdown', 'mousedown', 'touchstart']) scene().addEventListener(type, pressed)
    tap()
    pressed.mockClear()
    await vi.advanceTimersByTimeAsync(150)
    for (const type of ['pointerdown', 'mousedown', 'touchstart']) send(type, 500, scene())
    expect(pressed).not.toHaveBeenCalled()
    up()
    expect(google).toHaveBeenCalledTimes(3) // only the first click's
    await vi.advanceTimersByTimeAsync(400)
    down() // later on, it may be the start of looking around
    expect(pressed).toHaveBeenCalled()
  })
  test("Google isn't left thinking a finger is still down", async () => {
    await road()
    const cancelled = vi.fn()
    scene().addEventListener('pointercancel', (e) => cancelled(e.pointerId))
    tap()
    tap() // it never heard this one start
    expect(cancelled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(500)
    tap(500, scene(), { pointerId: 7 })
    expect(cancelled.mock.calls).toEqual([[7]])
  })
  test('once the view has come to rest, the next is Google\'s again', async () => {
    await road()
    tap()
    panorama.arrive('43,-83')
    await vi.advanceTimersByTimeAsync(2000)
    expect(tap()).toBe(true)
  })
  test('they go the way that was clicked', async () => {
    window.testMaps.links = ([lat, lng]) => [{ heading: 0, pano: `${lat + 1},${lng}` }, { heading: 60, pano: `${lat},${lng + 1}` }, { heading: 300, pano: `${lat},${lng - 1}` }]
    await road()
    tap()
    panorama.arrive('50,0')
    await settle()
    tap(980)
    await settle()
    expect(panorama.getPano()).toBe('50,1')
    tap(20)
    await settle()
    expect(panorama.getPano()).toBe('50,0')
    tap(520)
    expect(panorama.getPano()).toBe('51,0')
  })
  test("if Google doesn't move, the waiting ones are dropped", async () => {
    await road()
    tap()
    tap()
    await vi.advanceTimersByTimeAsync(2000)
    expect(tap()).toBe(true)
    panorama.arrive('43,-83')
    await vi.advanceTimersByTimeAsync(500)
    expect(panorama.getPano()).toBe('43,-83')
  })
  test('a key pressed after a click waits its turn', async () => {
    await road()
    tap()
    press('ArrowUp')
    expect(panorama.getPano()).toBe('40,-83')
    panorama.arrive('43,-83')
    await settle()
    expect(panorama.getPano()).toBe('44,-83')
  })
  test('looking around mid-glide is left alone', async () => {
    await road()
    tap()
    panorama.arrive('43,-83')
    await settle()
    google.mockClear()
    down(500)
    up(560)
    expect(google).toHaveBeenCalled()
    expect(panorama.getPano()).toBe('43,-83')
  })
  test('and so is a pinch', async () => {
    await road()
    tap()
    panorama.arrive('43,-83')
    await settle()
    down(500)
    down(600, scene(), { pointerId: 2, isPrimary: false })
    up(600, scene(), { pointerId: 2, isPrimary: false })
    up(500)
    expect(panorama.getPano()).toBe('43,-83')
  })
  test("a right-click isn't a step", async () => {
    await road()
    tap()
    panorama.arrive('43,-83')
    await settle()
    tap(500, scene(), { button: 2 })
    expect(panorama.getPano()).toBe('43,-83')
  })
  describe("Google's white arrows", () => {
    const arrow = (pano) => {
      viewer().insertAdjacentHTML('beforeend', `<svg><path pano="${pano}"></path></svg>`)
      return viewer().lastElementChild.firstChild
    }
    test('go straight there, even back the way you came mid-glide', async () => {
      await road()
      window.testMaps.glide = 500
      tap(500, arrow('41,-83'))
      expect(panorama.getPano()).toBe('41,-83')
      await settle()
      tap(500, arrow('40,-83'))
      await vi.advanceTimersByTimeAsync(3000)
      expect(panorama.getPano()).toBe('40,-83')
    })
    test('still drawn for a spot already left, mean the same way again', async () => {
      await road()
      const [on, back] = [arrow('41,-83'), arrow('39,-83')]
      viewer().lastElementChild.append(on) // one drawing holds both
      for (let i = 0; i < 4; i++) {
        tap(500, on)
        await vi.advanceTimersByTimeAsync(80)
      }
      expect(panorama.getPano()).toBe('44,-83')
      expect(back.isConnected).toBe(true)
    })
    test("beat a click on the road that Google hasn't acted on yet", async () => {
      await road()
      tap()
      tap(500, arrow('39,-83'))
      panorama.arrive('43,-83')
      await vi.advanceTimersByTimeAsync(3000)
      expect(panorama.getPano()).toBe('39,-83')
    })
  })
  test('so does Start point', async () => {
    await road()
    tap()
    session.goTo('40,-83')
    panorama.arrive('43,-83')
    expect(panorama.getPano()).toBe('40,-83')
  })
  test("the compass, Google's links and No move rounds are left alone", async () => {
    await road()
    tap()
    viewer().insertAdjacentHTML('beforeend', '<button>Compass</button>')
    const button = viewer().lastElementChild
    button.addEventListener('click', google)
    expect(tap(500, button)).toBe(true)
    session.release()
    await road({ locked: true })
    tap()
    expect(tap()).toBe(true)
    expect(panorama.getPano()).toBe('40,-83')
  })
  test("Enter on one of Google's buttons still works after a quick click", async () => {
    await road()
    tap()
    tap()
    press('Enter', scene())
    google.mockClear()
    scene().dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(google).toHaveBeenCalledTimes(1)
  })
  test("a click doesn't carry into the next round", async () => {
    await road()
    tap()
    tap()
    await play({ start: { panoId: '10,10', lat: 10, lng: 10 } })
    await vi.advanceTimersByTimeAsync(500)
    expect(panorama.getPano()).toBe('10,10')
  })
})
