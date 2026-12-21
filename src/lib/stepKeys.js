/**
 * Walking with the arrow keys (or W and S), done by the game instead of Google.
 * Google glides to the next photo for about a second and drops most taps made
 * meanwhile, and it only hears the keys while the view itself has the focus,
 * not after a click on one of the game's buttons. Here every tap goes straight
 * to the next photo, wherever the last click was. Turning is still Google's.
 */
const STEPS = { ArrowUp: 0, w: 0, W: 0, ArrowDown: 180, s: 180, S: 180 }
const TURNS = new Set(['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'])

/** Holding the key takes a step this often, about Google's own pace: any faster is a blur. */
const HOLD_MS = 750
/** How long to wait for Google to say what's next door to a new spot. Normally about 50 ms. */
const LINKS_MS = 2000

// These use the keys themselves: typing, choosing, and moving the guess map around.
const KEEPS_KEYS = 'input, select, textarea, [contenteditable], [data-keeps-keys]'
const COVERS_VIEW = '[data-covers-view]'

const apart = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

/** The photo next door most nearly in this direction, if any is within a quarter turn of it. */
function linkTowards(links, heading) {
  const [nearest] = (links ?? [])
    .filter((link) => link?.pano)
    .map((link) => ({ pano: link.pano, off: apart(link.heading, heading) }))
    .sort((a, b) => a.off - b.off)
  return nearest?.off < 90 ? nearest.pano : null
}

/**
 * Handles the keys for a viewer. `round()` gives the round on screen (an object
 * of its own, with `locked` if it can't move), or null between rounds.
 */
export function stepWithKeys(panorama, element, round) {
  let going = null // the spot on its way: { pano, round, timer }
  let waiting = [] // taps since then, as turns from the way you face
  let lastStep = 0

  function step(turn) {
    const pano = linkTowards(panorama.getLinks(), panorama.getPov().heading + turn)
    if (!pano) return
    going = { pano, round: round(), timer: setTimeout(arrived, LINKS_MS) }
    lastStep = Date.now()
    panorama.setPano(pano)
  }

  /** The new spot's links are here: take the next waiting tap, unless something else moved the view. */
  function arrived() {
    if (!going) return
    clearTimeout(going.timer)
    const same = going.round === round() && going.pano === panorama.getPano()
    going = null
    if (!same) waiting = []
    else if (waiting.length) step(waiting.shift())
  }
  panorama.addListener('links_changed', arrived)

  function onKey(e) {
    const now = round()
    if (!now || e.ctrlKey || e.metaKey || e.altKey) return
    const inView = element.contains(e.target)
    if (!inView && (e.target.closest?.(KEEPS_KEYS) || document.querySelector(COVERS_VIEW))) return

    if (e.key in STEPS && !now.locked) {
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat && (going || Date.now() - lastStep < HOLD_MS)) return
      if (going && going.round === now) waiting.push(STEPS[e.key])
      else {
        clearTimeout(going?.timer)
        waiting = []
        step(STEPS[e.key])
      }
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
}
