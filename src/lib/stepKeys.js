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
/** Longer than Google takes to glide to a new spot, about a second. */
const GLIDE_MS = 1500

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
 * Handles the keys for a viewer. `linksOf(pano)` looks up a spot's links, and
 * `round()` gives the round on screen (an object of its own, with `locked` if
 * it can't move), or null between rounds. Returns goTo(pano), for the game's
 * own jumps: they need the same care as a step.
 */
export function stepWithKeys(panorama, element, linksOf, round) {
  /** The last spot the view was sent to: { pano, round, at, links }. `links` is null until they're known. */
  let going = null
  let left = new Set() // the spots before it that Google may still be gliding to
  let waiting = [] // taps since then, as turns from the way you face

  const gliding = () => going?.round === round() && Date.now() - going.at < GLIDE_MS

  function goTo(pano) {
    if (!gliding()) left = new Set()
    left.add(panorama.getPano())
    const next = (going = { pano, round: round(), at: Date.now(), links: null })
    panorama.setPano(pano)
    const tooLong = new Promise((resolve) => setTimeout(resolve, LINKS_MS))
    Promise.race([linksOf(pano).catch(() => null), tooLong]).then((links) => {
      if (going !== next) return
      next.links = links ?? panorama.getLinks()
      if (next.round !== round()) waiting = []
      else if (waiting.length) step(waiting.shift())
    })
  }

  function step(turn) {
    // The viewer's own links are there at once, but during a glide they can be another spot's.
    const links = gliding() ? going.links : panorama.getLinks()
    const pano = linkTowards(links, panorama.getPov().heading + turn)
    if (pano) goTo(pano)
    else waiting = [] // a dead end
  }

  // At the end of a glide Google says the view is at that glide's spot, even if
  // it has been sent on since, which would lose the steps after it.
  panorama.addListener('pano_changed', () => {
    const pano = panorama.getPano()
    if (!going || pano === going.pano) return
    if (gliding() && left.has(pano)) panorama.setPano(going.pano)
    else {
      // Google moved the view itself, e.g. for a click on the road, or a new round began.
      going = null
      waiting = []
    }
  })

  function onKey(e) {
    const now = round()
    if (!now || e.ctrlKey || e.metaKey || e.altKey) return
    const inView = element.contains(e.target)
    if (!inView && (e.target.closest?.(KEEPS_KEYS) || document.querySelector(COVERS_VIEW))) return

    if (e.key in STEPS && !now.locked) {
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat && going && Date.now() - going.at < HOLD_MS) return
      if (gliding() && !going.links) waiting.push(STEPS[e.key])
      else {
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

  return (pano) => {
    waiting = []
    goTo(pano)
  }
}
