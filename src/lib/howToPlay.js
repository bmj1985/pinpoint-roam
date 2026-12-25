import { THE_DAILY, TRACKS } from './daily'
import { FAMOUS } from './famous'
import { MAX_ROUND_SCORE } from './geo'
import { describeLimit, FREE_LOOK_SECONDS, NO_MOVE, speedCounts } from './movement'
import { REGIONS } from './regions'

/**
 * The rules in plain words: what every game has in common, what each kind of game is, and what one game's settings
 * mean for the player about to start it. Scoring to the last point is in "How scoring works" (ScoringRules.vue).
 */

/** How any round goes. */
export const BASICS = Object.freeze([
  'Each round drops you somewhere in Google Street View.',
  'Look around for clues: signs, languages, roads, cars, buildings and the landscape.',
  'Open the map, place your pin where you think you are, and press Guess.',
  `The closer your pin, the more points: up to ${MAX_ROUND_SCORE.toLocaleString('en-US')} a round.`,
])

/** What's fair, in every game. The first is the rule itself and the rest say what it covers. */
export const FAIR_PLAY = Object.freeze([
  'No outside help: work each place out from what you can see.',
  'No searching the web, no other maps or apps, and no looking up photos.',
  "No hints from anyone else, and don't give places away to people who haven't played yet.",
])

/** What each of the day's games is, in a line. */
export const TRACK_BLURBS = Object.freeze({
  [THE_DAILY]: 'The main game: the same five places for everyone, once a day.',
  hare: 'The quick one: a minute a round, and a faster guess scores more.',
  tortoise: 'The slow one: three long rounds, with time to explore and get close.',
})

/** The kinds of game on the start screen, as [name, what it is], in the order they're met. */
export const GAME_TYPES = Object.freeze([
  ...Object.entries(TRACK_BLURBS).map(([id, blurb]) => [`${TRACKS[id].icon} ${TRACKS[id].name}`, blurb]),
  ['Challenges', 'A game you set up and send to others by link or code. Everyone plays the same places on their own time, and scores stay hidden until you finish.'],
  ['Your daily', "On the Single player tab: the day's three games again with other places, against your own scores, which only you see."],
  ['Single player', 'A game on your own, with any settings, as often as you like.'],
])

const where = ({ region }) => {
  if (region === FAMOUS) return 'at a famous landmark'
  if (region === 'world') return 'somewhere in the world'
  if (region === 'usa') return 'somewhere in the United States'
  return `somewhere in ${REGIONS[region]?.label ?? 'the world'}`
}

/**
 * What the player about to start a game should know, as short lines. `track` is which of the day's games it is, if
 * any, and `together` is whether others play the same places (a challenge or a group daily), where the clock never stops.
 */
export function gameBasics(settings, { track, together = false } = {}) {
  const { rounds, movement, timeLimit } = settings
  const limit = describeLimit(timeLimit).toLowerCase()
  return [
    track ? TRACK_BLURBS[track] : together && 'Everyone plays the same places, each on their own time.',
    `${rounds === 1 ? '1 round,' : `${rounds} rounds, each`} ${where(settings)}.`,
    movement === NO_MOVE ? "Look all around from one spot: you can't move." : 'You can move along the roads and look around.',
    timeLimit
      ? `You have ${limit} a round. If time runs out, a pin you've placed still counts, and no pin scores 0.`
      : "There's no time limit.",
    speedCounts(settings)
      ? `After a ${FREE_LOOK_SECONDS}-second free look, the faster you guess, the more you score.`
      : 'Only how close your pin is counts, not how fast you guess.',
    together && timeLimit && "A round's clock keeps running if you leave, so start when you have the time.",
    track && 'It ends at midnight where you are.',
  ].filter(Boolean)
}
