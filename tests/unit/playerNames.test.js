import { describe, expect, it } from 'vitest'
import { shortName } from '../../src/lib/playerNames.js'

describe('shortName: a first name and the last name’s initial, to tell players apart', () => {
  it('takes the first name and the initial of the last name', () => {
    expect(shortName('Brandon Johnson')).toBe('Brandon J.')
    expect(shortName('Ana de Armas')).toBe('Ana A.')
    expect(shortName('Mary-Jane O’Neil')).toBe('Mary-Jane O.')
  })
  it('keeps a one-word name as it is', () => {
    expect(shortName('lukedjohnson7')).toBe('lukedjohnson7')
    expect(shortName('  Seth  ')).toBe('Seth')
  })
  it('keeps a last word that is not a name, such as a number, whole', () => {
    expect(shortName('Player 2')).toBe('Player 2')
  })
  it('uppercases the initial, and falls back to Player', () => {
    expect(shortName('keyi zhang')).toBe('keyi Z.')
    expect(shortName('')).toBe('Player')
    expect(shortName(undefined)).toBe('Player')
  })
  it('leaves the initial off when asked for the first name only', () => {
    expect(shortName('Brandon Johnson', { lastInitial: false })).toBe('Brandon')
  })
})
