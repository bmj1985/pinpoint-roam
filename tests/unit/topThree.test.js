import { expect, test } from 'vitest'
import { topThree } from '../../src/lib/topThree'

const round = (score, distanceKm) => ({ lat: 1, lng: 2, score, distanceKm })
const result = (name, total, rounds, more = {}) => ({ name, total, rounds, finishedAt: 5, ...more })
const board = (results, rounds = 2) => ({ settings: { rounds }, results })

test('the three best totals of those who finished, best first, with their places', () => {
  const top = topThree(board({
    a: result('Ana Smith', 5000, [round(2500, 10), round(2500, 10)], { photoURL: 'https://lh3.googleusercontent.com/a' }),
    b: result('Ben', 9000, [round(4500, 1), round(4500, 1)]),
    c: result('Cy', 7000, [round(3500, 5), round(3500, 5)]),
    d: result('Di', 100, [round(50, 900), round(50, 900)]),
  }))
  expect(top).toEqual([
    { id: 'b', name: 'Ben', photoURL: '', total: 9000, place: 1 },
    { id: 'c', name: 'Cy', photoURL: '', total: 7000, place: 2 },
    { id: 'a', name: 'Ana Smith', photoURL: 'https://lh3.googleusercontent.com/a', total: 5000, place: 3 },
  ])
})

test('someone who did not play every round is left out', () => {
  const top = topThree(board({
    a: { name: 'Ana', total: 4900, rounds: [round(4900, 1)] },
    b: result('Ben', 3000, [round(1500, 50), round(1500, 50)]),
  }))
  expect(top.map((p) => p.name)).toEqual(['Ben'])
})

test('the same total goes to whoever was closer, and the very same share a place', () => {
  const top = topThree(board({
    a: result('Ana', 6000, [round(3000, 40), round(3000, 40)]),
    b: result('Ben', 6000, [round(3000, 10), round(3000, 10)]),
    c: result('Cy', 6000, [round(3000, 10), round(3000, 10)]),
  }))
  expect(top.map((p) => [p.name, p.place])).toEqual([['Ben', 1], ['Cy', 1], ['Ana', 3]])
})

test('rounds saved as Firebase saves a list still count', () => {
  const top = topThree(board({ a: { name: 'Ana', total: 10, rounds: { 0: round(5, 1), 1: round(5, 1) } } }))
  expect(top).toHaveLength(1)
})

test('a board without its own settings goes by the number of rounds given', () => {
  const results = { a: { name: 'Ana', total: 10, rounds: [round(5, 1), round(5, 1)] } }
  expect(topThree({ results }, 3)).toEqual([])
  expect(topThree({ results }, 2)).toHaveLength(1)
})

test.each([[null], [undefined], [{}], [{ results: {} }]])('nobody on %o', (nothing) => expect(topThree(nothing, 5)).toEqual([]))
