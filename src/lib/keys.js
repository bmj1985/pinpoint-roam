import { onBeforeUnmount, onMounted } from 'vue'

/** What has a use for Enter itself, so it's left alone while one has the focus. */
const USES_ENTER = 'a, button, input, select, textarea, summary, [role="button"]'

/**
 * Runs `fn` when Enter is pressed while the calling component is on screen.
 * Not for a held-down key, whose repeats would run on into the next screen, or
 * while a window is open.
 */
export function onEnter(fn) {
  const onKey = (e) => {
    if (e.key !== 'Enter' || e.repeat || e.defaultPrevented) return
    if (e.target.closest?.(USES_ENTER) || document.querySelector('dialog[open]')) return
    fn()
  }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
}

const STEPS = { ArrowRight: 1, ArrowLeft: -1 }

/** Put on a tablist's keydown: the left and right arrow keys pick the tab beside the one with the focus, round to the other end. */
export function switchTab(e) {
  const tabs = [...e.currentTarget.querySelectorAll('[role="tab"]')]
  const at = tabs.indexOf(e.target)
  if (!STEPS[e.key] || at < 0) return
  e.preventDefault()
  const next = tabs[(at + STEPS[e.key] + tabs.length) % tabs.length]
  next.focus()
  next.click()
}
