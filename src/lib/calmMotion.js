import { zoomStep } from './camera'
import { reduceMotion } from './settings'

/**
 * The player's Reduce motion setting, for what Google animates by itself:
 * zooming with its buttons, the wheel, a double click or the keyboard, and
 * gliding from spot to spot in Street View. We found no Google option that
 * turns these glides off, so the map gets its own zoom that jumps, and a
 * plain cover hides each step until the next picture is there.
 */

/** Map options that leave zooming to calmZoom while Reduce motion is on. */
export const calmOptions = () => ({ zoomControl: !reduceMotion.value, disableDoubleClickZoom: reduceMotion.value })

/** How far a wheel turns for one zoom level, in pixels, and the least time between two. */
const WHEEL_STEP = 60
const WHEEL_WAIT_MS = 150

/** Adds the jumping zoom to the shared map, once. Returns a function that shows or hides its buttons, for each new screen. */
export function calmZoom(map, element, corner) {
  const zoom = (by, offset) => {
    const at = map.getCenter()
    map.moveCamera(zoomStep({ center: { lat: at.lat(), lng: at.lng() }, zoom: map.getZoom() }, by, { offset, min: map.get('minZoom') ?? 1 }))
  }
  const inStreetView = () => map.getStreetView().getVisible()

  const buttons = document.createElement('div')
  for (const [text, label, by] of [['＋', 'Zoom the map in', 1], ['－', 'Zoom the map out', -1]]) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = text
    button.title = label
    button.setAttribute('aria-label', label)
    button.style.cssText = 'display:block;width:40px;height:40px;background:#fff;color:#1f2937;font-size:20px;border:1px solid #d1d5db'
    button.addEventListener('click', () => zoom(by))
    buttons.append(button)
  }
  buttons.style.margin = '10px'
  map.controls[corner].push(buttons)

  let turned = 0
  let last = 0
  element.addEventListener('wheel', (e) => {
    if (!reduceMotion.value || inStreetView()) return
    e.preventDefault()
    e.stopPropagation()
    if (e.timeStamp - last < WHEEL_WAIT_MS) return
    // Firefox can count in lines; a trackpad pinch comes as small turns with ctrl.
    turned += e.deltaY * (e.deltaMode === 1 ? 20 : 1) * (e.ctrlKey ? 10 : 1)
    if (Math.abs(turned) < WHEEL_STEP) return
    const box = element.getBoundingClientRect()
    zoom(turned < 0 ? 1 : -1, { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 })
    turned = 0
    last = e.timeStamp
  }, { capture: true, passive: false })
  element.addEventListener('keydown', (e) => {
    const by = { '+': 1, '=': 1, '-': -1, _: -1 }[e.key]
    if (!by || !reduceMotion.value || inStreetView()) return
    e.preventDefault()
    e.stopPropagation()
    zoom(by)
  }, true)

  return () => (buttons.style.display = reduceMotion.value ? '' : 'none')
}

/** Long enough for Google's glide to the next spot. */
const STEP_MS = 700

/** Covers `element` for each step in `panorama`, so it cuts to the next spot. */
export function calmSteps(panorama, element) {
  let cover
  let timer
  panorama.addListener('pano_changed', () => {
    if (!reduceMotion.value || panorama.getVisible?.() === false) return
    if (!cover) {
      cover = document.createElement('div')
      cover.dataset.testid = 'step-cover'
      cover.style.cssText = 'position:absolute;inset:0;z-index:1000000;background:#1f2937'
    }
    element.append(cover)
    clearTimeout(timer)
    timer = setTimeout(() => cover.remove(), STEP_MS)
  })
}
