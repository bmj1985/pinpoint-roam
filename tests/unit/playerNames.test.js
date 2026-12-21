import { describe, expect, it } from 'vitest'
import { chosenName, shortName, splitName } from '../../src/lib/playerNames.js'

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

describe('a name chosen in Settings: a first name and a last initial', () => {
  it('is saved the way it shows', () => {
    expect(chosenName({ first: ' Bran ', initial: 'j' })).toEqual({ name: 'Bran J.', error: '' })
    expect(chosenName({ first: 'Bran', initial: ' ' })).toEqual({ name: 'Bran', error: '' })
    expect(chosenName({ first: 'Mary   Ann', initial: 'é' })).toEqual({ name: 'Mary Ann É.', error: '' })
    for (const name of ['Bran J.', 'Bran', 'Mary Ann É.']) expect(shortName(name)).toBe(name)
  })
  it('needs a first name of 20 characters or fewer, and an initial that is a letter', () => {
    expect(chosenName({ first: '  ', initial: 'J' }).error).toBe('Enter a first name.')
    expect(chosenName({ first: '...', initial: '' }).error).toBe('Enter a first name.')
    expect(chosenName({ first: 'x'.repeat(21), initial: '' }).error).toBe('Keep the first name to 20 characters.')
    expect(chosenName({ first: 'Bran', initial: '7' }).error).toBe('The last initial must be a letter.')
  })
  it('starts from the name as it shows now', () => {
    expect(splitName('Brandon Johnson')).toEqual({ first: 'Brandon', initial: 'J' })
    expect(splitName('Mary Ann J.')).toEqual({ first: 'Mary Ann', initial: 'J' })
    expect(splitName('lukedjohnson7')).toEqual({ first: 'lukedjohnson7', initial: '' })
    expect(splitName('Player 2')).toEqual({ first: 'Player 2', initial: '' })
  })
})
