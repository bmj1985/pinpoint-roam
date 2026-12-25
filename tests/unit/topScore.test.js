import { expect, test } from 'vitest'
import { tookTopScore } from '../../src/lib/topScore'

const player = (id, total, km = 100) => ({ id, name: id, total, rounds: [{ score: total, distanceKm: km }] })

test('the best total of several is a top score', () => expect(tookTopScore([player('luke', 3000), player('me', 4000)], 'me')).toBe(true))
test('second place is not', () => expect(tookTopScore([player('luke', 4500), player('me', 4000)], 'me')).toBe(false))
test('the first to finish has nobody to beat', () => expect(tookTopScore([player('me', 5000)], 'me')).toBe(false))
test('the same total goes to whoever was closer', () => {
  expect(tookTopScore([player('luke', 4000, 50), player('me', 4000, 20)], 'me')).toBe(true)
  expect(tookTopScore([player('luke', 4000, 20), player('me', 4000, 50)], 'me')).toBe(false)
})
test('a shared first place counts', () => expect(tookTopScore([player('luke', 4000), player('me', 4000)], 'me')).toBe(true))
test.each([[[], 'me'], [undefined, 'me'], [[player('luke', 1), player('ana', 2)], 'me'], [[player('luke', 1), player('me', 2)], '']])('nothing for %o as %o', (standings, uid) =>
  expect(tookTopScore(standings, uid)).toBe(false))
