import { FAMOUS } from './famous'
import { MOVEMENTS } from './movement'
import { pickAreaConfig } from './pickAreas'
import { REGIONS } from './regions'

/** The numbers of rounds that fill the box with one tap, next to the most there can be. */
export const QUICK_ROUNDS = [3, 5, 10]

/**
 * A game longer than this saves how many rounds a player has done (`played`), as the
 * database adds up the rounds of shorter ones itself (see database.rules.json).
 * Long lists of rounds are also shown more compactly.
 */
export const LONG_GAME = 10

// Counted here, so the form needn't load the outlines and landmarks (a test checks them).
const US_STATES = 51 // with DC
const FAMOUS_COUNTRIES = 55

/** The most rounds a game can have: one in every country (or US state), as none comes up twice. No move reaches more of them. */
export function mostRounds(region, movement) {
  if (region === FAMOUS) return FAMOUS_COUNTRIES
  return pickAreaConfig(region, movement).names?.size ?? US_STATES
}

const plural = (n) => `${n} ${n === 1 ? 'round' : 'rounds'}`

/**
 * What the rounds box keeps from what was typed: a whole number from 1 to the most for
 * these settings, with a note when it changed what was typed. Blank or not a number keeps `previous`.
 */
export function clampRounds(typed, { region, movement }, previous) {
  const text = String(typed ?? '').trim()
  const value = Number(text)
  const wanted = text && Number.isFinite(value) ? value : Number(previous)
  const most = mostRounds(region, movement)
  const rounds = Math.min(most, Math.max(1, Math.round(wanted)))
  let why = ''
  if (wanted > most) {
    const places = region === 'usa' ? 'state (and DC)' : region === FAMOUS ? 'country with a landmark' : 'country'
    const where = region === FAMOUS || region === 'usa' ? REGIONS[region].label : `${REGIONS[region].label}, ${MOVEMENTS[movement]}`
    why = `: one for each ${places} in ${where}`
  } else if (wanted < 1) why = ', the fewest allowed'
  else if (rounds !== wanted) why = ': whole rounds only'
  return { rounds, note: why && `Changed to ${plural(rounds)}${why}.` }
}
