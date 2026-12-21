import { describe, expect, test } from 'vitest'
import { rematchForm } from '../../src/lib/rematch'

const HOUR = 3_600_000
const challenge = (s = {}, { name = 'Saturday fun', hours = 24 } = {}) => ({
  name,
  createdAt: 1_000_000,
  closesAt: 1_000_000 + hours * HOUR + 1234, // the server's clock adds a little
  settings: { region: 'europe', movement: 'none', rounds: 3, timeLimit: 600, speed: true, scoring: 7, ...s },
})

describe('a rematch fills in the new challenge form like the old one', () => {
  test('same name, region, movement, rounds, time per round, scoring and length', () => {
    expect(rematchForm(challenge())).toEqual({
      name: 'Saturday fun', region: 'europe', movement: 'none', rounds: 3,
      noLimit: false, minutes: 10, speed: true, window: 24, customDays: 2,
    })
  })
  test('no time limit', () => {
    expect(rematchForm(challenge({ timeLimit: 0, speed: false }))).toMatchObject({ noLimit: true, minutes: 5, speed: false })
  })
  test('open for days', () => {
    expect(rematchForm(challenge({}, { hours: 72 }))).toMatchObject({ window: 'custom', customDays: 3 })
  })
  test('an odd length goes to the next choice up', () => {
    expect(rematchForm(challenge({}, { hours: 8 }))).toMatchObject({ window: 12 })
    expect(rematchForm(challenge({}, { hours: 30 }))).toMatchObject({ window: 'custom', customDays: 2 })
  })
  test('no name', () => {
    expect(rematchForm(challenge({}, { name: '' })).name).toBe('')
    expect(rematchForm({ ...challenge(), name: undefined }).name).toBe('')
  })
  test('a challenge from before the Movement setting moved around', () => {
    const { movement, ...old } = challenge().settings
    expect(rematchForm({ ...challenge(), settings: old }).movement).toBe('move')
  })
  test('no creation time: a day', () => {
    expect(rematchForm({ ...challenge(), createdAt: undefined }).window).toBe(24)
  })
})
