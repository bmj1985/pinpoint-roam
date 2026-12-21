import { expect, test } from 'vitest'
import { dailyCode } from '../../src/lib/daily'
import { pageName, PAGES } from '../../src/lib/pageNames'

const DAILY = dailyCode('2026-12-21')
const menu = { phase: 'menu', code: '' }

test.each([
  ['the home page', { page: 'challenges' }, {}, '/'],
  ['single player', { page: 'single' }, {}, '/single'],
  ['past challenges', { page: 'past' }, {}, '/past'],
  ['badges', { page: 'badges' }, {}, '/badges'],
  ['settings', { page: 'settings' }, {}, '/settings'],
  ['a challenge before playing', { page: 'challenge' }, { view: 'intro', code: 'ABCDE' }, '/c/:code'],
  ['one just made', { page: 'challenge' }, { view: 'created', code: 'ABCDE' }, '/c/:code'],
  ['a round', { page: 'challenge' }, { view: 'playing', code: 'ABCDE' }, '/c/:code/play'],
  ["a round's result", { page: 'challenge' }, { view: 'round-result', code: 'ABCDE' }, '/c/:code/play'],
  ['the leaderboard', { page: 'challenge' }, { view: 'standings', code: 'ABCDE' }, '/c/:code/leaderboard'],
  ["today's daily", { page: 'challenge' }, { view: 'intro', code: DAILY }, '/daily'],
  ["the daily's leaderboard", { page: 'challenge' }, { view: 'standings', code: DAILY }, '/daily/leaderboard'],
  ['a challenge still loading', { page: 'challenge' }, { view: null, code: '' }, null],
])('%s', (_, route, challenge, name) => {
  expect(pageName(route, menu, { view: null, code: '', ...challenge })).toBe(name)
  if (name) expect(PAGES).toHaveProperty([name])
})

test.each([
  ['playing', 'QWERT', '/play/:code'],
  ['result', 'QWERT', '/play/:code'],
  ['summary', 'QWERT', '/play/:code/summary'],
  ['playing', 'DAILY', '/play/daily'],
  ['summary', 'DAILY', '/play/daily/summary'],
  ['menu', '', null], // still loading, or on the way out
])('a single player game: %s of %s', (phase, code, name) => {
  expect(pageName({ page: 'play' }, { phase, code }, { view: null, code: '' })).toBe(name)
  if (name) expect(PAGES).toHaveProperty([name])
})
