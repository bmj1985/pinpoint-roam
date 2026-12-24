import { describe, expect, test } from 'vitest'
import { distanceScale, haversineKm, latitudePoints, maxRoundScore, newScoring, scoreForDistance, scoreGuess, spotOnDistance, usesPlaces } from '../../src/lib/geo'
import { roundClock, speedCounts, speedMultiplier, startDelay } from '../../src/lib/movement'

// These pin down the scoring as it is. A change to a rule needs a new scoring
// version, so that challenges already under way keep theirs.

const right = { rightCountry: true, rightContinent: true }
const wrongCountry = { rightCountry: false, rightContinent: true }
const wrongBoth = { rightCountry: false, rightContinent: false }
const game = (settings) => ({ region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 6, ...settings })
const score = (km, settings, seconds, places) => scoreGuess(km, game(settings), seconds, places).score

test('distance between two points', () => {
  expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111.19, 2)
  expect(haversineKm({ lat: 0, lng: 179.5 }, { lat: 0, lng: -179.5 })).toBeCloseTo(111.19, 2)
})

test.each([[0, 5000], [0.025, 5000], [0.2, 5000], [0.201, 4999], [100, 4756], [500, 3894], [1000, 3033], [2000, 1839], [5000, 410], [20000, 0]])(
  '%d km away scores %d', (km, points) => expect(scoreForDistance(km)).toBe(points))

describe('speed', () => {
  test.each([
    [60, 0, 1], [60, 10, 1], [60, 40, 0.75], [60, 70, 0.5], [60, 500, 0.5],
    [120, 70, 0.75], [120, 130, 0.5], [180, 70, 0.83], [180, 190, 0.5],
    [300, 10, 1], [300, 40, 0.95], [300, 160, 0.75], [300, 310, 0.5],
  ])('up to scoring 6, with a %d s limit, a guess at %d s keeps × %d', (limit, at, share) => expect(speedMultiplier(at, limit, 6)).toBe(share))

  test.each([
    [60, 0, 1], [60, 10, 1], [60, 40, 0.85], [60, 70, 0.7], [60, 500, 0.7],
    [120, 70, 0.85], [180, 70, 0.9], [300, 160, 0.85], [300, 310, 0.7],
  ])('in scoring 7, with a %d s limit, a guess at %d s keeps × %d', (limit, at, share) => expect(speedMultiplier(at, limit, 7)).toBe(share))
  test.each([[60, 10, 1], [60, 40, 0.75], [60, 70, 0.5], [300, 310, 0.5], [3600, 1810, 0.75], [10, 15, 0.75], [10, 20, 0.5]])(
    'in scoring 9 and 10, with a %d s limit, a guess at %d s keeps × %d', (limit, at, share) => {
      for (const scoring of [9, 10]) expect(speedMultiplier(at, limit, scoring)).toBe(share)
    })
  test.each([
    [60, 10, 1], [60, 25, 0.58], [60, 40, 0.39], [60, 55, 0.29], [60, 70, 0.25], [60, 500, 0.25], [300, 40, 0.8], [3600, 1810, 0.39], [10, 10, 1], [10, 15, 0.39],
  ])('in scoring 11 and 12, along a steep curve, with a %d s limit, a guess at %d s keeps × %d', (limit, at, share) => {
    for (const scoring of [11, 12]) expect(speedMultiplier(at, limit, scoring)).toBe(share)
  })
  test.each([
    [60, 0, 1], [60, 10, 1], [60, 25, 0.59], [60, 40, 0.34], [60, 55, 0.19], [60, 70, 0.1], [60, 500, 0.1], [300, 40, 0.81], [3600, 1810, 0.34], [10, 10, 1], [10, 15, 0.34],
  ])('from scoring 13, along a gentler curve to a tenth, with a %d s limit, a guess at %d s keeps × %d', (limit, at, share) => {
    for (const scoring of [13, 14]) expect(speedMultiplier(at, limit, scoring)).toBe(share)
  })
  test('games made with scoring 8 keep 70% at the buzzer', () => expect(speedMultiplier(70, 60, 8)).toBe(0.7))
  test('the first challenges, with no scoring version, keep the old curve', () => expect(speedMultiplier(70, 60)).toBe(0.5))

  test('only counts when chosen, and needs a time limit', () => {
    expect(score(500, { timeLimit: 60, speed: true }, 40, right)).toBe(2921)
    expect(score(500, { timeLimit: 60, speed: false }, 40, right)).toBe(3894)
    expect(speedCounts({ movement: 'move', timeLimit: 0, speed: true })).toBe(false)
  })
  test('always counted in No move before it was a setting', () => {
    expect(speedCounts({ movement: 'none', timeLimit: 60 })).toBe(true)
    expect(speedCounts({ movement: 'move', timeLimit: 60 })).toBe(false)
  })
})

describe('speed weighs less (7)', () => {
  test('a round is distance × speed, at worst 70% of it', () => {
    expect(scoreGuess(500, game({ timeLimit: 60, speed: true, scoring: 7 }), 40, wrongBoth)).toEqual({
      score: 3310, distanceScore: 3894, seconds: 40, multiplier: 0.85,
    })
    expect(score(500, { timeLimit: 60, speed: true, scoring: 7 }, 70, right)).toBe(2726)
  })
})

describe('the time limit sets how much a miss is forgiven (8)', () => {
  const MILE = 1.609344
  const at = (minutes, more) => ({ scoring: 8, timeLimit: minutes * 60, ...more })
  test.each([
    [1, 500, 4177], [1, 1000, 3489], [3, 1000, 2681], [5, 500, 3344], [30, 500, 1866], [30, 1000, 697], [30, 0, 5000],
  ])('with %d minutes, %d miles away scores %d', (minutes, miles, points) => expect(score(miles * MILE, at(minutes))).toBe(points))
  test('5 minute rounds score as they did before', () => {
    for (const km of [0, 1, 100, 500, 2000, 5000]) expect(score(km, at(5))).toBe(score(km, { scoring: 7, timeLimit: 300 }))
  })
  test('longer than an hour, or no limit, counts as an hour', () => {
    for (const minutes of [61, 180, 0]) expect(distanceScale(game(at(minutes)))).toBe(distanceScale(game(at(60))))
  })
  test('under a minute counts as a minute', () => {
    for (const seconds of [10, 20, 30, 59]) expect(distanceScale(game({ scoring: 8, timeLimit: seconds }))).toBe(distanceScale(game(at(1))))
  })
  test('speed is taken off afterwards, as before', () =>
    expect(scoreGuess(500 * MILE, game(at(1, { speed: true })), 40)).toEqual({ score: 3550, distanceScore: 4177, seconds: 40, multiplier: 0.85 }))
  test('older games keep their points, whatever their time limit', () => {
    for (const scoring of [undefined, 2, 6, 7]) expect(distanceScale(game({ scoring, timeLimit: 60 }))).toBe(2000)
  })
  test('new games use it only over the whole world', () => {
    for (const region of ['world', 'famous']) expect(newScoring({ region, timeLimit: 300 })).toBe(8)
    for (const region of ['usa', 'europe', 'asia', 'africa']) expect(newScoring({ region })).toBe(7)
  })
  test('games where speed counts get the version where it weighs more, forgiving misses just the same', () => {
    const speedy = (region) => newScoring({ region, movement: 'move', timeLimit: 60, speed: true })
    expect(speedy('world')).toBe(14)
    expect(speedy('usa')).toBe(13)
    expect(distanceScale(game({ scoring: 14, timeLimit: 60 }))).toBe(distanceScale(game({ scoring: 8, timeLimit: 60 })))
    expect(distanceScale(game({ scoring: 13, timeLimit: 60 }))).toBe(2000)
  })
})

describe('close misses cost more in long rounds (15 and 16)', () => {
  const MILE = 1.609344
  const at = (minutes, scoring = 15) => ({ scoring, timeLimit: minutes * 60 })
  test.each([
    [60, 1, 4743], [60, 25, 3840], [60, 100, 2949], [60, 500, 1536], [30, 25, 4005], [20, 1, 4803], [10, 25, 4612],
  ])('with %d minutes, %d miles away scores %d', (minutes, miles, points) => expect(score(miles * MILE, at(minutes))).toBe(points))
  test('rounds up to 5 minutes score as before', () => {
    for (const minutes of [1, 3, 5]) for (const km of [0, 0.3, 5, 500, 5000]) expect(score(km, at(minutes))).toBe(score(km, at(minutes, 8)))
  })
  test('any pin within 150 feet gets it all, and says so', () => {
    expect([score(0.0457, at(60)), score(0.0458, at(60))]).toEqual([5000, 4956])
    expect([at(60), at(10), at(5)].map((s) => spotOnDistance(game(s)))).toEqual(['150 feet', '150 feet', '650 feet'])
  })
  test('no limit counts as an hour', () => expect(score(40, at(0))).toBe(score(40, at(60))))
  test('new World and Famous games over 5 minutes use it, with or without speed', () => {
    const of = (more) => newScoring({ region: 'world', movement: 'move', timeLimit: 360, ...more })
    expect([of(), of({ timeLimit: 0 }), of({ region: 'famous' }), of({ speed: true })]).toEqual([15, 15, 15, 16])
    expect([of({ timeLimit: 300 }), of({ timeLimit: 300, speed: true }), of({ region: 'usa' })]).toEqual([8, 14, 7])
    expect(speedMultiplier(200, 1800, 16)).toBe(speedMultiplier(200, 1800, 14))
  })
})

describe('the place under the pin no longer counts (6)', () => {
  test('the wrong country or continent costs nothing', () => {
    expect(scoreGuess(500, game(), 0, wrongCountry)).toEqual({ score: 3894 })
    expect(scoreGuess(500, game(), 0, wrongBoth)).toEqual({ score: 3894 })
    expect(score(500, { region: 'usa' }, 0, wrongCountry)).toBe(3894)
  })
  test('with speed on, a round is distance × speed and nothing else', () =>
    expect(scoreGuess(500, game({ timeLimit: 60, speed: true }), 40, wrongBoth)).toEqual({
      score: 2921, distanceScore: 3894, seconds: 40, multiplier: 0.75,
    }))
  test('No move World earns no latitude bonus (Madrid for Columbus)', () =>
    expect(scoreGuess(6487, game({ movement: 'none' }), 0, { ...wrongBoth, latitudeOff: 0.42 })).toEqual({ score: 195 }))
  test("so the game doesn't need to look up the place", () => {
    expect(usesPlaces(game())).toBe(false)
    expect(usesPlaces(game({ movement: 'none' }))).toBe(false)
  })
})

const five = { scoring: 5 }

describe('5: penalties everywhere', () => {
  test('200 for the wrong country, 300 more for the wrong continent', () => {
    expect(score(500, five, 0, wrongCountry)).toBe(3694)
    expect(score(500, five, 0, wrongBoth)).toBe(3394)
  })
  test('come off after speed', () => expect(score(500, { ...five, timeLimit: 60, speed: true }, 40, wrongCountry)).toBe(2721))
  test('the continent only counts in World games', () => expect(score(500, { ...five, region: 'europe' }, 0, wrongBoth)).toBe(3694))
  test('never take a round below 0', () => expect(score(6487, five, 0, wrongBoth)).toBe(0))
  test("cost nothing if the place couldn't be looked up", () => expect(score(500, five, 0, {})).toBe(3894))
})

describe('5: latitude bonus in No move World', () => {
  const noMove = { movement: 'none', scoring: 5 }
  test.each([[0, 500], [1, 460], [5, 300], [10, 100], [10.1, 0], [undefined, 0]])('%s° off is worth %d', (off, points) =>
    expect(latitudePoints(off)).toBe(points))
  test('is added after penalties have emptied a round (Madrid for Columbus)', () =>
    expect(scoreGuess(6487, game(noMove), 0, { ...wrongBoth, latitudeOff: 0.42 })).toEqual({
      score: 484, distanceScore: 195, countryPenalty: 200, continentPenalty: 300, latitudeBonus: 484, latitudeOff: 0.4,
    }))
  test('never gives back more than the penalties took', () =>
    expect(score(500, noMove, 0, { ...wrongCountry, latitudeOff: 0 })).toBe(3894))
  test('needs a wrong place, No move and World', () => {
    expect(score(500, noMove, 0, { ...right, latitudeOff: 0 })).toBe(3894)
    expect(score(500, five, 0, { ...wrongCountry, latitudeOff: 0 })).toBe(3694)
    expect(score(500, { ...noMove, region: 'europe' }, 0, { ...wrongCountry, latitudeOff: 0 })).toBe(3694)
  })
})

describe('challenges made with older rules keep them', () => {
  const none = { movement: 'none', timeLimit: 60, speed: undefined }
  const exact = { latitudeOff: 0 }
  test('the first ones: distance, and speed in No move', () => {
    expect(score(500, { ...none, scoring: undefined }, 40, wrongBoth)).toBe(2921)
    expect(scoreGuess(500, { region: 'world', timeLimit: 60 }, 40, wrongBoth)).toEqual({ score: 3894 })
  })
  test('2: No move bonuses for the right place, up to 5,200', () => {
    expect(score(500, { ...none, scoring: 2 }, 40, right)).toBe(3154)
    expect(score(0, { ...none, scoring: 2 }, 0, right)).toBe(5200)
    expect(maxRoundScore(game({ ...none, scoring: 2 }))).toBe(5200)
  })
  test('3: penalties in No move only', () => {
    expect(score(500, { ...none, scoring: 3 }, 40, wrongBoth)).toBe(2421)
    expect(score(500, { scoring: 3 }, 0, wrongBoth)).toBe(3894)
  })
  test('4: penalties everywhere, but no latitude bonus', () => {
    expect(score(500, { ...none, scoring: 4, speed: false }, 40, { ...wrongBoth, ...exact })).toBe(3394)
    expect(score(500, { scoring: 4 }, 0, wrongBoth)).toBe(3394)
  })
})

describe('the round clock', () => {
  const clock = (settings, at) => roundClock(game(settings), at)
  test('there is none without a limit', () => expect(clock({}, 5)).toBeNull())
  test('5 minutes, Accuracy only', () => {
    expect(clock({ timeLimit: 300 }, 0)).toMatchObject({ text: '5:00', freeLook: false, over: false })
    expect(clock({ timeLimit: 300 }, 290)).toMatchObject({ text: '0:10', urgent: true })
    expect(clock({ timeLimit: 300 }, 300)).toMatchObject({ text: '0:00', over: true })
  })
  test('a round under a minute counts down to its start, then has the same free look, and a later warning', () => {
    const short = { timeLimit: 10, speed: true }
    expect(startDelay(short)).toBe(3000)
    expect(clock(short, -2.5)).toMatchObject({ countdown: 3, freeLook: true, text: '0:10', over: false })
    expect(clock(short, 9)).toMatchObject({ countdown: 0, freeLook: true, text: '0:01', urgent: false })
    expect(clock(short, 10)).toMatchObject({ freeLook: false, text: '0:10', urgent: false })
    expect(clock(short, 17)).toMatchObject({ text: '0:03', urgent: true })
    expect(clock(short, 20)).toMatchObject({ text: '0:00', over: true })
    expect([10, 15, 20].map((at) => speedMultiplier(at, 10, 14))).toEqual([1, 0.34, 0.1])
    for (const timeLimit of [0, 60, 300]) expect(startDelay({ timeLimit })).toBe(0)
  })
  test('5 minutes, Speed counts: 10 free seconds first', () => {
    const fast = { timeLimit: 300, speed: true }
    expect(clock(fast, 0)).toMatchObject({ text: '0:10', freeLook: true, urgent: false })
    expect(clock(fast, 10)).toMatchObject({ text: '5:00', freeLook: false })
    expect(clock(fast, 309)).toMatchObject({ text: '0:01', over: false })
    expect(clock(fast, 310)).toMatchObject({ over: true })
  })
})

test('how close earns all 5,000 distance points, in words, is what the scoring gives', () => {
  const at = (timeLimit, scoring = 8) => spotOnDistance(game({ scoring, timeLimit }))
  expect([at(60), at(180), at(300), at(3600), at(0), at(3600, 7)]).toEqual(['1,400 feet', '840 feet', '650 feet', '180 feet', '180 feet', '650 feet'])
  for (const timeLimit of [60, 300, 3600]) {
    const km = (Number(at(timeLimit).replace(/\D/g, '')) / 5280) * 1.609344
    expect(score(km, { scoring: 8, timeLimit })).toBe(5000)
    expect(score(km * 1.1, { scoring: 8, timeLimit })).toBe(4999)
  }
})
