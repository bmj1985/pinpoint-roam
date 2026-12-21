import { isDailyCode } from './daily'

/**
 * Every page the page counter tells apart, in the order the admin page lists
 * them. They're the addresses in route.js with codes left out, except that a
 * challenge has one address for its start page, rounds and leaderboard, and
 * the group daily is a challenge, so those get names of their own.
 * database.rules.json accepts only these.
 */
export const PAGES = {
  '/': 'Home',
  '/single': 'Single player',
  '/c/:code': 'Challenge: start page',
  '/c/:code/play': 'Challenge: playing',
  '/c/:code/leaderboard': 'Challenge: leaderboard',
  '/daily': "Today's daily: start page",
  '/daily/play': "Today's daily: playing",
  '/daily/leaderboard': "Today's daily: leaderboard",
  '/play/:code': 'Single player: playing',
  '/play/:code/summary': 'Single player: final result',
  '/play/daily': 'Your daily: playing',
  '/play/daily/summary': 'Your daily: final result',
  '/past': 'Past challenges',
  '/badges': 'Badges',
  '/settings': 'Settings',
}

const MENUS = { challenges: '/', single: '/single', past: '/past', badges: '/badges', settings: '/settings' }
/** The end of the name for each of a challenge's screens (`view` in the challenge store). */
const SCREENS = { created: '', intro: '', playing: '/play', 'round-result': '/play', standings: '/leaderboard' }
/** DAILY_GAME in the game store. */
const YOUR_DAILY = 'DAILY'

/** The page on screen, or null while one is loading or being left. `game` and `challenge` are the stores. */
export function pageName(route, game, challenge) {
  if (route.page === 'challenge') {
    if (!challenge.view) return null
    return (isDailyCode(challenge.code) ? '/daily' : '/c/:code') + SCREENS[challenge.view]
  }
  if (route.page === 'play') {
    if (game.phase === 'menu') return null
    return `/play/${game.code === YOUR_DAILY ? 'daily' : ':code'}${game.phase === 'summary' ? '/summary' : ''}`
  }
  return MENUS[route.page]
}
