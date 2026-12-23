import { describe, expect, test } from 'vitest'
import { scoreGuess } from '../../src/lib/geo'
import { distanceChart, speedChart, UNITS } from '../../src/lib/scoringCharts'

const game = (more) => ({ region: 'world', movement: 'move', timeLimit: 300, speed: false, scoring: 8, ...more })
const names = (chart) => chart.lines.map((l) => l.name)
const own = (chart) => chart.lines.filter((l) => l.own).map((l) => l.name)

describe('points by distance', () => {
  test("a game's own time is next to others, shortest first, and only once", () => {
    const of = (timeLimit) => distanceChart(game({ timeLimit }), UNITS.miles, 500)
    expect(names(of(300))).toEqual(['1 min', '5 min', '30 min'])
    expect(names(of(600))).toEqual(['1 min', '5 min', '10 min', '30 min'])
    expect(names(of(0))).toEqual(['1 min', '5 min', '30 min', 'No limit'])
    expect([own(of(300)), own(of(600)), own(of(0))]).toEqual([['5 min'], ['10 min'], ['No limit']])
  })
  test("one line where the time limit doesn't count", () => expect(names(distanceChart(game({ scoring: 7 }), UNITS.miles, 500))).toEqual(['5 min']))
  test('goes as far as its units do, with the distance being tried marked', () => {
    const { lines, mark } = distanceChart(game({ scoring: 7 }), UNITS.km, 1000)
    expect(lines[0].data[0]).toEqual([0, 5000])
    expect(lines[0].data.at(-1)).toEqual([5000, 410])
    expect(mark).toEqual([1000, 3033])
  })
})

describe('points by when you guess', () => {
  const fast = game({ timeLimit: 60, speed: true })
  test('level through the free look, then down to 70% in scoring 8, as a round is scored', () => {
    const { lines, mark } = speedChart(fast, UNITS.miles, 500, 40)
    const { data } = lines.find((l) => l.own)
    expect(data[0]).toEqual([0, 4177])
    expect(data[1]).toEqual([10, 4177])
    expect(data.at(-1)).toEqual([70, 2924])
    expect(mark).toEqual([40, scoreGuess(500 * UNITS.miles.km, fast, 40).score])
  })
  test('next to a perfect pin, unless that is what is being tried', () => {
    expect(names(speedChart(fast, UNITS.miles, 500, 40))).toEqual(['Spot on', '500 mi'])
    const { lines } = speedChart(fast, UNITS.miles, 0, 40)
    expect(lines).toMatchObject([{ name: 'Spot on', own: true }])
  })
})

test('short rounds are named in seconds, and have the free look too', () => {
  const short = game({ timeLimit: 10, speed: true, scoring: 12 })
  expect(own(distanceChart(short, UNITS.miles, 500))).toEqual(['10 sec'])
  const { lines, x, about } = speedChart(short, UNITS.miles, 0, 15)
  expect(x.max).toBe(20)
  expect([lines[0].data[0], lines[0].data.at(-1)]).toEqual([[0, 5000], [20, 1250]])
  expect(about).toContain('5,000 points in the first 10 seconds')
})
