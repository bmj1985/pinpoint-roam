import { describe, expect, test } from 'vitest'
import { cellBox, cellsTouching, decodeCells, encodeCells, gridFor, MAX_CELL_KM, MIN_CELL_KM } from '../../src/lib/coverage'
import { contains, makePlace, searchRadiusM } from '../../src/lib/pickAreas'

const box = (s, w, n, e) => [[[w, s], [e, s], [e, n], [w, n]]]
const sideKm = (grid) => grid.dLat * 111.195

describe('the grid over a country', () => {
  test('covers its whole outline', () => {
    const place = makePlace('p', [box(10, 20, 14, 27)])
    const grid = gridFor(place)
    const [s, w, n, e] = cellBox(grid, grid.rows - 1, grid.cols - 1)
    expect([grid.s, grid.w]).toEqual([10, 20])
    expect(n).toBeGreaterThanOrEqual(14)
    expect(e).toBeGreaterThanOrEqual(27)
    expect(s).toBeLessThan(14)
    expect(w).toBeLessThan(27)
  })
  test('has squares of about a fifteenth of its width, from 2 to 50 km', () => {
    expect(sideKm(gridFor(makePlace('mid', [box(0, 0, 3, 3)])))).toBeCloseTo((3 * 111.195) / 15, 0)
    expect(sideKm(gridFor(makePlace('tiny', [box(0, 0, 0.02, 0.02)])))).toBeCloseTo(MIN_CELL_KM, 1)
    expect(sideKm(gridFor(makePlace('huge', [box(0, 0, 40, 60)])))).toBeCloseTo(MAX_CELL_KM, 1)
  })
  test('keeps squares roughly square away from the equator', () => {
    const grid = gridFor(makePlace('north', [box(59, 10, 61, 14)]))
    expect(grid.dLng * Math.cos((60 * Math.PI) / 180)).toBeCloseTo(grid.dLat, 2)
  })
  test("never has a square wider than the game's search radius, so a photo found from its centre is always in reach", () => {
    for (const size of [0.01, 0.1, 1, 5, 20, 60]) {
      const place = makePlace('p', [box(0, 0, size, size)])
      const diagonalM = Math.SQRT2 * sideKm(gridFor(place)) * 1000
      expect(diagonalM).toBeLessThanOrEqual(searchRadiusM(place))
    }
  })
})

describe('the squares a country touches', () => {
  test('are those with any of the country in them', () => {
    const place = makePlace('p', [box(0, 0, 1, 1)])
    const grid = { s: 0, w: 0, dLat: 0.6, dLng: 0.6, rows: 2, cols: 2 }
    expect(cellsTouching(place, grid, contains)).toEqual([0, 1, 2, 3])
  })
  test('include a square with only a tiny island in it', () => {
    const place = makePlace('p', [box(0, 0, 1, 1), box(2.31, 2.31, 2.33, 2.33)])
    const grid = { s: 0, w: 0, dLat: 1, dLng: 1, rows: 3, cols: 3 }
    expect(cellsTouching(place, grid, contains)).toContain(8)
    expect(cellsTouching(place, grid, contains)).not.toContain(4)
  })
})

describe('the coverage file', () => {
  test('stores which squares have photos, and gives them back as boxes', () => {
    const grid = { s: 10, w: 20, dLat: 0.5, dLng: 1, rows: 3, cols: 4 }
    const entry = JSON.parse(JSON.stringify(encodeCells(grid, [0, 5, 11])))
    expect(decodeCells(entry)).toEqual([
      [10, 20, 10.5, 21],
      [10.5, 21, 11, 22],
      [11, 23, 11.5, 24],
    ])
  })
  test('stays small for a big country', () => {
    const grid = { s: 41, w: 27, dLat: 0.45, dLng: 0.94, rows: 92, cols: 175 }
    const all = Array.from({ length: grid.rows * grid.cols }, (_, i) => i)
    expect(JSON.stringify(encodeCells(grid, all)).length).toBeLessThan(3000)
  })
})
