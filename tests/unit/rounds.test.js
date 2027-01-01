import { beforeEach, describe, expect, test } from 'vitest'
import { FAMOUS_PLACES } from '../../src/lib/famousPlaces'
import { loadPickArea } from '../../src/lib/pickAreas'
import { REGIONS } from '../../src/lib/regions'
import { clampRounds, mostRounds } from '../../src/lib/rounds'
import { serveOutlines } from '../support/outlines'
import rules from '../../database.rules.json'

beforeEach(serveOutlines)

describe('the most rounds', () => {
  test.each(['move', 'none'])('is the number of countries or states each region really has (%s)', async (movement) => {
    for (const region of Object.keys(REGIONS).filter((r) => r !== 'famous'))
      expect([region, mostRounds(region, movement)]).toEqual([region, (await loadPickArea(region, movement)).places.length])
    expect(mostRounds('famous', movement)).toBe(new Set(FAMOUS_PLACES.map((p) => p.in)).size)
  })
  test('is higher in No move, which reaches more countries', () =>
    expect(mostRounds('world', 'none')).toBeGreaterThan(mostRounds('world', 'move')))
  test('the database takes as many, and no more', () => {
    const most = Math.max(...Object.keys(REGIONS).flatMap((r) => ['move', 'none'].map((m) => mostRounds(r, m))))
    const text = JSON.stringify(rules)
    expect(text.match(new RegExp(`newData\\.val\\(\\) <= ${most}\\b`, 'g'))).toHaveLength(4) // two kinds of game, and two badge counts
  })
})

describe('the rounds box', () => {
  const africa = { region: 'africa', movement: 'move' }
  test('keeps any whole number that fits', () => {
    for (const n of [1, 7, 14]) expect(clampRounds(String(n), africa, 5)).toEqual({ rounds: n, note: '' })
  })
  test('says why it changed what was typed', () => {
    expect(clampRounds('50', africa, 5)).toEqual({ rounds: 14, note: 'Changed to 14 rounds: one for each country in Africa, Move around.' })
    expect(clampRounds('99', { region: 'usa', movement: 'none' }, 5).note).toBe('Changed to 51 rounds: one for each state (and DC) in United States.')
    expect(clampRounds('99', { region: 'famous', movement: 'move' }, 5).note).toBe('Changed to 55 rounds: one for each country with a landmark in Famous places.')
    expect(clampRounds('0', africa, 5)).toEqual({ rounds: 1, note: 'Changed to 1 round, the fewest allowed.' })
    expect(clampRounds('2.5', africa, 5)).toEqual({ rounds: 3, note: 'Changed to 3 rounds: whole rounds only.' })
  })
  test('keeps the last number while empty, if that still fits', () => {
    expect(clampRounds('', africa, 5)).toEqual({ rounds: 5, note: '' })
    expect(clampRounds('', africa, 50).rounds).toBe(14)
  })
})
