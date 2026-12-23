import { describe, expect, test } from 'vitest'
import { plan } from '../../scripts/copy-players-to-test.mjs'

const live = {
  players: { ann: { streak: { count: 4, best: 4, lastDay: '2026-12-22' }, badges: { x: 1, y: 2 }, close: { AAA22: { mile: 1 } } } },
  myChallenges: { ann: { AAA22: 5 } },
  soloResults: { ann: { '9A111': { total: 3 }, '9A222': { total: 0 } } },
  soloDaily: { '9A111': { createdBy: 'zed', locations: [1] }, '9A222': { createdBy: 'zed' } },
  challenges: {
    AAA22: { createdBy: 'zed', creatorName: 'Zed', listed: true, name: 'Quiz', results: { ann: { name: 'Ann' }, zed: { name: 'Zed' } } },
    BBB22: { createdBy: 'zed', results: { zed: { name: 'Zed' } } },
    CCC22: { createdBy: 'ann', creatorName: 'Ann' },
    '9A222': { results: { ann: { name: 'Ann' } } },
  },
}
const onTest = { players: { ANN: { badges: { x: 9 }, streak: { count: 1 } } } }
const update = plan(live, onTest, { ann: 'ANN' }, ['9A222'])

describe('copying players to the test site', () => {
  test('their results move to their test ID, and today\'s dailies are left unplayed', () => {
    expect(update).toMatchObject({ 'soloResults/ANN/9A111': { total: 3 }, 'myChallenges/ANN/AAA22': 5, 'challenges/AAA22': { name: 'Quiz', results: { ANN: { name: 'Ann' } } } })
    expect(update['challenges/CCC22']).toEqual({ createdBy: 'ANN', creatorName: 'Ann' })
    expect(JSON.stringify(update)).not.toContain('9A222')
  })
  test('nothing about anyone else goes along', () => {
    expect(JSON.stringify(update)).not.toMatch(/zed/i)
    expect(update).not.toHaveProperty(['challenges/BBB22'])
  })
  test('what the test site has stays, except the streak', () => {
    expect(update).not.toHaveProperty(['players/ANN/badges/x'])
    expect(update).toMatchObject({ 'players/ANN/badges/y': 2, 'players/ANN/streak/count': 4 })
    const again = plan(live, { ...onTest, challenges: { AAA22: { name: 'Quiz' } } }, { ann: 'ANN' }, ['9A222'])
    expect(again['challenges/AAA22/results/ANN']).toEqual({ name: 'Ann' })
    expect(again).not.toHaveProperty(['challenges/AAA22'])
  })
})
