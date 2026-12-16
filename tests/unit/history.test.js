// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest'
import { leave, onBackOrForward, push, replace, route } from '../../src/lib/route'

beforeEach(() => {
  history.replaceState(null, '', '/')
  replace('/')
})

test('going to a page adds a step, changing the address does not', () => {
  const add = vi.spyOn(history, 'pushState')
  push('/c/GAME2')
  expect(route.value).toEqual({ page: 'challenge', code: 'GAME2' })
  push('/c/GAME2')
  replace('/challenge')
  expect(route.value.page).toBe('challenges')
  expect(add).toHaveBeenCalledTimes(1)
})

test('leaving a page opened from its menu is a step back; from a shared link it goes to the menu', () => {
  const back = vi.spyOn(history, 'back').mockImplementation(() => {})
  replace('/c/GAME2')
  leave('challenge')
  expect(location.pathname).toBe('/challenge')
  expect(back).not.toHaveBeenCalled()
  push('/c/GAME2')
  leave('play') // not the page on screen
  expect(back).not.toHaveBeenCalled()
  leave('challenge')
  expect(back).toHaveBeenCalledTimes(1)
})

test('the Back and Forward buttons say which page to show', () => {
  const show = vi.fn()
  onBackOrForward(show)
  history.replaceState(null, '', '/play/GAME2/1')
  window.dispatchEvent(new Event('popstate'))
  expect(show).toHaveBeenCalledWith({ page: 'play', code: 'GAME2' })
})
