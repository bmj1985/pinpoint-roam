// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest'
import { awayFrom, forgetAway, watchAway } from '../../src/lib/away'

let hidden = false
const show = (visible) => {
  hidden = !visible
  document.dispatchEvent(new Event('visibilitychange'))
}
const wait = (seconds) => vi.advanceTimersByTime(seconds * 1000)
beforeEach(() => {
  localStorage.clear()
  hidden = false
  vi.useFakeTimers({ now: 1_800_000_000_000 })
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => (hidden ? 'hidden' : 'visible'))
  return () => vi.useRealTimers()
})

test('adds up each time the game is hidden', () => {
  const stop = watchAway('me/ABCDE/0')
  expect(awayFrom('me/ABCDE/0')).toEqual({ away: 0, awaySeconds: 0 })
  show(false); wait(20); show(true); wait(5)
  show(false); wait(10); show(true)
  expect(awayFrom('me/ABCDE/0')).toEqual({ away: 2, awaySeconds: 30 })
  stop()
})
test('counts the time so far if the round ends while hidden', () => {
  const stop = watchAway('me/ABCDE/0')
  show(false); wait(40)
  expect(awayFrom('me/ABCDE/0')).toEqual({ away: 1, awaySeconds: 40 })
  stop()
})
test('leaving the round with Exit, or closing the page while hidden, counts until coming back', () => {
  watchAway('me/ABCDE/0')()
  wait(60)
  let stop = watchAway('me/ABCDE/0')
  expect(awayFrom('me/ABCDE/0')).toEqual({ away: 1, awaySeconds: 60 })
  show(false); stop(); wait(30); hidden = false
  stop = watchAway('me/ABCDE/0')
  expect(awayFrom('me/ABCDE/0')).toEqual({ away: 2, awaySeconds: 90 })
  stop()
})
test('each round starts from nothing', () => {
  const stop = watchAway('me/ABCDE/0')
  show(false); wait(20); show(true)
  forgetAway('me/ABCDE/0')
  stop()
  expect(awayFrom('me/ABCDE/0')).toEqual({ away: 0, awaySeconds: 0 })
  watchAway('me/ABCDE/1')()
  expect(awayFrom('me/ABCDE/0')).toEqual({ away: 0, awaySeconds: 0 })
})
test('works without storage', () => {
  const broken = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
  const stop = watchAway('me/ABCDE/0')
  show(false); wait(20); show(true)
  expect(awayFrom('me/ABCDE/0')).toEqual({ away: 1, awaySeconds: 20 })
  stop()
  broken.mockRestore()
})
