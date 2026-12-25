import { expect, test } from 'vitest'
import { BASICS, FAIR_PLAY, GAME_TYPES, gameBasics, TRACK_BLURBS } from '../../src/lib/howToPlay'
import { TRACK_IDS, TRACKS } from '../../src/lib/daily'

test('the first rule of fair play is no outside help', () => {
  expect(FAIR_PLAY[0]).toMatch(/^No outside help/)
  expect(FAIR_PLAY.join(' ')).toMatch(/searching the web/)
})

test('the basics say how a round goes and what a pin can earn', () => {
  expect(BASICS).toHaveLength(4)
  expect(BASICS.at(-1)).toContain('5,000')
})

test("each of the day's games has a line, and so does every kind of game", () => {
  expect(Object.keys(TRACK_BLURBS)).toEqual(TRACK_IDS)
  expect(GAME_TYPES.map(([name]) => name)).toEqual(['🌍 The Daily', '🐇 Hare', '🐢 Tortoise', 'Challenges', 'Your daily', 'Single player'])
})

test('The Daily: the main game, 5 rounds of 3 minutes, moving, accuracy only', () => {
  expect(gameBasics(TRACKS.daily.settings, { track: 'daily', together: true })).toEqual([
    'The main game: the same five places for everyone, once a day.',
    '5 rounds, each somewhere in the world.',
    'You can move along the roads and look around.',
    "You have 3 minutes a round. If time runs out, a pin you've placed still counts, and no pin scores 0.",
    'Only how close your pin is counts, not how fast you guess.',
    "A round's clock keeps running if you leave, so start when you have the time.",
    'It ends at midnight where you are.',
  ])
})

test('Hare says that speed counts, and Tortoise how long its rounds are', () => {
  const hare = gameBasics(TRACKS.hare.settings, { track: 'hare', together: true })
  expect(hare[0]).toBe(TRACK_BLURBS.hare)
  expect(hare).toContain('After a 10-second free look, the faster you guess, the more you score.')
  expect(hare.join(' ')).toContain('You have 1 minute a round.')
  const tortoise = gameBasics(TRACKS.tortoise.settings, { track: 'tortoise', together: true })
  expect(tortoise).toContain('3 rounds, each somewhere in the world.')
  expect(tortoise.join(' ')).toContain('You have 30 minutes a round.')
})

test('a challenge with no move, no limit and famous places', () => {
  expect(gameBasics({ region: 'famous', movement: 'none', rounds: 10, timeLimit: 0, speed: false }, { together: true })).toEqual([
    'Everyone plays the same places, each on their own time.',
    '10 rounds, each at a famous landmark.',
    "Look all around from one spot: you can't move.",
    "There's no time limit.",
    'Only how close your pin is counts, not how fast you guess.',
  ])
})

test.each([['usa', 'the United States'], ['europe', 'Europe'], ['asia', 'Asia'], ['africa', 'Africa']])('a game in %s says where', (region, name) =>
  expect(gameBasics({ region, movement: 'move', rounds: 1, timeLimit: 30 })[0]).toBe(`1 round, somewhere in ${name}.`))

test('short rounds give their time in seconds, and a game on your own has no line about others', () => {
  const lines = gameBasics({ region: 'world', movement: 'move', rounds: 3, timeLimit: 30, speed: true })
  expect(lines[2]).toMatch(/^You have 30 seconds a round\./)
  expect(lines.join(' ')).not.toMatch(/Everyone|keeps running|midnight/)
})
