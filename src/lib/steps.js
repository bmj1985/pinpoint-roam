/**
 * Walking with the arrow keys (or W and S), and with quick clicks or taps, done
 * by the game instead of Google. Google glides to the next photo for about a
 * second and drops most of what's pressed or tapped meanwhile, and it only
 * hears the keys while the view itself has the focus, not after a click on one
 * of the game's buttons. Here every press goes straight to the next photo,
 * wherever the last click was. A first click on the road is still Google's,
 * since it can jump further; those that quickly follow each step on from where
 * it goes. Turning and looking around are Google's.
 */
const STEPS = { ArrowUp: 0, w: 0, W: 0, ArrowDown: 180, s: 180, S: 180 }
const TURNS = new Set(['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'])

/** Holding the key takes a step this often, about Google's own pace: any faster is a blur. */
const HOLD_MS = 750
/** How long to wait for Google to say what's next door to a new spot. Normally about 50 ms. */
const LINKS_MS = 2000
/** Longer than Google takes to glide to a new spot, about a second. */
const GLIDE_MS = 1500
/** Longer than Google takes to act on a click on the road, up to about 0.9 s. */
const CLICK_MS = 1500
/** Longer than Google waits to see if a click is the start of a double-click, which would call it off. */
const DOUBLE_MS = 400
/** A finger or mouse that moves further than this many pixels is looking around, not tapping. */
const TAP_PX = 8

// These use the keys themselves: typing, choosing, and moving the guess map around.
const KEEPS_KEYS = 'input, select, textarea, [contenteditable], [data-keeps-keys]'
const COVERS_VIEW = '[data-covers-view]'

const apart = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

/**
 * How far to the side of the middle a point is, in degrees. Street View's
 * middle is about a quarter of its width from the eye, doubling with each step
 * of zoom (measured on a computer and at phone size).
 */
function sideways(x, { left, width }, zoom) {
  return (Math.atan((x - left - width / 2) / (0.265 * width * 2 ** zoom)) * 180) / Math.PI
}

/** The photo next door most nearly in this direction, if any is within a quarter turn of it. */
function linkTowards(links, heading) {
  const [nearest] = (links ?? [])
    .filter((link) => link?.pano)
    .map((link) => ({ pano: link.pano, off: apart(link.heading, heading) }))
    .sort((a, b) => a.off - b.off)
  return nearest?.off < 90 ? nearest.pano : null
}

/**
 * Handles the keys for a viewer. `linksOf(pano)` looks up a spot's links, and
 * `round()` gives the round on screen (an object of its own, with `locked` if
 * it can't move), or null between rounds. Returns goTo(pano), for the game's
 * own jumps: they need the same care as a step.
 */
export function takeSteps(panorama, element, linksOf, round) {
  /** The last spot the view was sent to: { pano, round, at, links }. `links` is null until they're known. */
  let going = null
  let left = new Set() // the spots before it that Google may still be gliding to
  let ways = new Map() // the heading each spot since then was reached by
  let waiting = [] // presses and taps since then, as the headings to go
  /** A click on the road that Google hasn't acted on yet: { round, at, overruled }. */
  let clicked = null

  let press = null // the finger or mouse button that's down on the view: { id, x, y }
  let taken = false // whether this tap is the game's, so Google mustn't act on it as well

  const gliding = () => going?.round === round() && Date.now() - going.at < GLIDE_MS
  const awaitingGoogle = () => clicked?.round === round() && !clicked.overruled && Date.now() - clicked.at < CLICK_MS

  /** Notes where the view is going, and takes the next waiting step once that spot's links are known. */
  function follow(pano) {
    const next = (going = { pano, round: round(), at: Date.now(), links: null })
    const tooLong = new Promise((resolve) => setTimeout(resolve, LINKS_MS))
    Promise.race([linksOf(pano).catch(() => null), tooLong]).then((links) => {
      if (going !== next) return
      next.links = links ?? panorama.getLinks()
      if (next.round !== round()) waiting = []
      else if (waiting.length) step(waiting.shift())
    })
  }

  function goTo(pano, heading) {
    if (!gliding()) {
      left = new Set()
      ways = new Map()
    }
    left.add(panorama.getPano())
    ways.set(pano, heading)
    follow(pano)
    panorama.setPano(pano)
  }

  /** The game's own jump, or one of Google's arrows: drops whatever was waiting. */
  function jumpTo(pano, heading) {
    waiting = []
    if (awaitingGoogle()) clicked.overruled = true
    goTo(pano, heading)
  }

  function step(heading) {
    // The viewer's own links are there at once, but during a glide they can be another spot's.
    const pano = linkTowards(gliding() ? going.links : panorama.getLinks(), heading)
    if (pano) goTo(pano, heading)
    else waiting = [] // a dead end
  }

  /** Steps now, or as soon as it's known where from. */
  function stepSoon(heading) {
    if (awaitingGoogle() || (gliding() && !going.links)) return waiting.push(heading)
    waiting = []
    step(heading)
  }

  /** Google redraws its arrows a moment after a move. Until then they're the last spot's, and mean the same way again. */
  function followArrow(arrow) {
    const pano = arrow.getAttribute('pano')
    const isNear = (id) => going.links?.some((link) => link.pano === id)
    const old = gliding() && [...arrow.closest('svg').querySelectorAll('[pano]')].some((a) => !isNear(a.getAttribute('pano')))
    if (old && ways.has(pano)) stepSoon(ways.get(pano))
    else jumpTo(pano, panorama.getLinks()?.find((link) => link.pano === pano)?.heading ?? panorama.getPov().heading)
  }

  panorama.addListener('pano_changed', () => {
    const pano = panorama.getPano()
    if (pano === going?.pano) return
    const late = clicked?.overruled && clicked.round === round() && Date.now() - clicked.at < CLICK_MS
    // At the end of a glide Google says the view is at that glide's spot, even if
    // it has been sent on since, which would lose the steps after it.
    if (gliding() && (left.has(pano) || late)) return panorama.setPano(going.pano)
    // Google moved the view itself, for a click on the road, or a new round began.
    if (awaitingGoogle()) {
      left = new Set()
      ways = new Map()
      follow(pano)
    } else {
      going = null
      waiting = []
    }
    clicked = null
  })

  function onKey(e) {
    taken = false // Enter on one of Google's buttons is a click with no tap before it
    const now = round()
    if (!now || e.ctrlKey || e.metaKey || e.altKey) return
    const inView = element.contains(e.target)
    if (!inView && (e.target.closest?.(KEEPS_KEYS) || document.querySelector(COVERS_VIEW))) return

    if (e.key in STEPS && !now.locked) {
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat && going && Date.now() - going.at < HOLD_MS) return
      stepSoon(panorama.getPov().heading + STEPS[e.key])
    } else if (TURNS.has(e.key) && !inView) {
      const scene = element.querySelector('.widget-scene')
      if (!scene) return
      e.preventDefault()
      e.stopPropagation()
      scene.focus({ preventScroll: true }) // so Google hears the key come up too
      const { key, code, keyCode, which } = e
      scene.dispatchEvent(new KeyboardEvent('keydown', { key, code, keyCode, which, bubbles: true, cancelable: true }))
    }
  }
  window.addEventListener('keydown', onKey, true)

  element.addEventListener('pointerdown', (e) => {
    taken = false
    // A second finger makes it a pinch.
    press = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null
    // Google mustn't hear of a second click just after its own, or it does neither.
    if (awaitingGoogle() && Date.now() - clicked.at < DOUBLE_MS && e.target.closest?.('.widget-scene')) taken = true
  }, true)

  /** Takes a tap as a step if it's the game's to take. Returns whether it was. */
  function onTap(e) {
    const now = round()
    if (!now || now.locked) return false
    const arrow = e.target.closest?.('[pano]')
    if (arrow) {
      followArrow(arrow)
      return true
    }
    const scene = e.target.closest?.('.widget-scene')
    if (!scene) return false
    if (!awaitingGoogle() && !gliding()) {
      waiting = []
      clicked = { round: now, at: Date.now(), overruled: false }
      return false
    }
    stepSoon(panorama.getPov().heading + sideways(e.clientX, scene.getBoundingClientRect(), panorama.getZoom() ?? 0))
    return true
  }

  element.addEventListener('pointerup', (e) => {
    const tapped = press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= TAP_PX
    press = null
    const heard = !taken // whether Google knows of this finger
    taken = (tapped && onTap(e)) || taken
    if (!heard || !taken) return
    // Left waiting for it to come up, Google would ignore the next tap.
    const { pointerId, pointerType, isPrimary, clientX, clientY } = e
    e.target.dispatchEvent(new PointerEvent('pointercancel', { pointerId, pointerType, isPrimary, clientX, clientY, bubbles: true }))
  }, true)
  // Google hears a tap from these. They follow the listeners above, which decide whose it is.
  for (const type of ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend', 'click', 'dblclick']) {
    element.addEventListener(type, (e) => {
      if (!taken) return
      e.stopImmediatePropagation()
      if (type === 'touchend') e.preventDefault() // no made-up mouse click after it
    }, true)
  }

  return jumpTo
}
