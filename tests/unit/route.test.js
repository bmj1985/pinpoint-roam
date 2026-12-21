import { describe, expect, test } from 'vitest'
import { challengePath, menuOf, parseRoute, playPath } from '../../src/lib/route'

const at = (path) => parseRoute(new URL(path, 'https://game.test'))

describe('what each address shows', () => {
  test.each([
    ['/', { page: 'challenges', code: '' }],
    ['/anything-else', { page: 'challenges', code: '' }],
    ['/challenge', { page: 'challenges', code: '' }],
    ['/challenge/', { page: 'challenges', code: '' }],
    ['/challenges', { page: 'challenges', code: '' }],
    ['/single', { page: 'single', code: '' }],
    ['/single/', { page: 'single', code: '' }],
    ['/c/ABCDE', { page: 'challenge', code: 'ABCDE' }],
    ['/c/ABCDE/', { page: 'challenge', code: 'ABCDE' }],
    ['/play/ABCDE/2', { page: 'play', code: 'ABCDE' }],
    ['/play/abcde/2/', { page: 'play', code: 'ABCDE' }],
    ['/play/ABCDE', { page: 'play', code: 'ABCDE' }],
    ['/play', { page: 'play', code: '' }],
  ])('%s', (path, expected) => expect(at(path)).toEqual(expected))

  test('links shared before challenges had an address still open them', () => {
    expect(at('/?c=ABCDE')).toEqual({ page: 'challenge', code: 'ABCDE' })
  })
  test('the addresses the game makes lead back to the same page', () => {
    expect(at(challengePath('ABCDE'))).toEqual({ page: 'challenge', code: 'ABCDE' })
    expect(playPath('ABCDE', 3)).toBe('/play/ABCDE/3')
    expect(at(playPath('ABCDE', 3))).toEqual({ page: 'play', code: 'ABCDE' })
  })
})

test('"Back to menu" goes to the Challenge tab from a challenge, and to single player from a game', () => {
  expect(menuOf('challenge')).toBe('/')
  expect(menuOf('play')).toBe('/single')
})

test('/badges is your Badges page, and goes back to the Challenge tab', () => {
  expect(at('/badges')).toEqual({ page: 'badges', code: '' })
  expect(at('/badges/')).toEqual({ page: 'badges', code: '' })
  expect(menuOf('badges')).toBe('/')
})
