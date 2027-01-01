import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { boardCloses, DAILY_SETTINGS, dailyCode, dailyName, dayStarts, FIRST_DAILY, latestDay, nextDay, previousDay, TRACK_IDS, TRACKS } from '../../src/lib/daily'
import { loadRules, NOW, reads, seed, set, update } from '../support/rulesEmulator'

const HOUR = 3_600_000
const PHOTO = 'https://lh3.googleusercontent.com/a/me=s96-c'
const place = (i = 0) => ({ panoId: `pano-${i}`, lat: 48.85 + (i % 40), lng: 2.29 })
const places = (n) => Array.from({ length: n }, (_, i) => place(i))
/** A daily's places, as saved for a day. */
const ahead = (day, change) => ({ createdBy: 'me', opensAt: dayStarts(day), locations: places(5), ready: true, ...change })
const settings = (change) => ({ region: 'world', movement: 'move', rounds: 3, timeLimit: 120, speed: false, scoring: 7, ...change })
const challenge = (change) => ({
  name: 'Friday', createdBy: 'me', creatorName: 'me', createdAt: NOW, closesAt: Date.now() + HOUR, settings: settings(), locations: places(3), ...change,
})
/** One already in the database, which holds times rather than the wish for one. */
const saved = (change) => challenge({ createdAt: 1, ...change })
const without = (value, key) => Object.fromEntries(Object.entries(value).filter(([k]) => k !== key))

beforeAll(loadRules)
beforeEach(() => seed({ admins: { boss: true } }))

describe('a new challenge', () => {
  test.each([
    ['as the game saves it', {}],
    ['listed for everyone', { listed: true }],
    ['with 10 second rounds', { settings: settings({ timeLimit: 10 }) }],
    ['with 10 rounds, no limit', { settings: settings({ rounds: 10, timeLimit: 0 }), locations: places(10) }],
    ['with 1 round', { settings: settings({ rounds: 1 }), locations: places(1) }],
    ['with 7 rounds', { settings: settings({ rounds: 7 }), locations: places(7) }],
    ['with a round in every country', { settings: settings({ rounds: 212, movement: 'none' }), locations: places(212) }],
    ['famous places', { settings: settings({ region: 'famous' }), locations: places(3).map((p) => ({ ...p, heading: 45, pitch: -5.5, place: 'eiffel-tower' })) }],
    ['No move, where speed counts', { settings: settings({ movement: 'none', speed: true }) }],
  ])('is taken %s', async (_, change) => expect(await set('challenges/ABCDE', challenge(change))).toBe(true))
  test('is taken without a name', async () => expect(await set('challenges/ABCDE', without(challenge(), 'name'))).toBe(true))
  test.each([
    ['results for someone else', { results: { luke: { name: 'me', total: 0 } } }],
    ['anything the game never saves', { extra: 'x' }],
    ['places that are not places', { locations: ['x', 'y', 'z'] }],
    ['too few places', { locations: places(2) }],
    ['a place off the map', { locations: [place(), place(), { ...place(), lat: 91 }] }],
    ['a place with something extra', { locations: [place(), place(), { ...place(), note: 'x' }] }],
    ['a very long photo ID', { locations: [place(), place(), { ...place(), panoId: 'x'.repeat(300) }] }],
    ['a made-up region', { settings: settings({ region: 'moon' }) }],
    ['no rounds', { settings: settings({ rounds: 0 }), locations: places(1) }],
    ['half a round', { settings: settings({ rounds: 2.5 }) }],
    ['more rounds than any region has countries', { settings: settings({ rounds: 213 }), locations: places(213) }],
    ['more places than rounds', { locations: places(4) }],
    ['an odd time limit', { settings: settings({ timeLimit: 61 }) }],
    ['a time limit under 10 seconds', { settings: settings({ timeLimit: 9 }) }],
    ['another setting', { settings: settings({ extra: 1 }) }],
    ['someone else as its creator', { createdBy: 'luke' }],
    ['another time of creation', { createdAt: 5 }],
  ])('is refused with %s', async (_, change) => expect(await set('challenges/ABCDE', challenge(change))).toBe(false))
  test('is refused without a Google sign-in', async () => {
    expect(await set('challenges/ABCDE', challenge(), {})).toBe(false)
    expect(await set('challenges/ABCDE', challenge(), { uid: 'me', claims: { provider: 'anonymous' } })).toBe(false)
  })
  test('never replaces one', async () => {
    await seed({ challenges: { ABCDE: saved({ createdBy: 'luke' }) } })
    expect(await set('challenges/ABCDE', challenge())).toBe(false)
  })
})

describe('playing one', () => {
  const mine = 'challenges/ABCDE/results/me'
  const who = { uid: 'me', claims: { picture: PHOTO } }
  const start = () => ({ name: 'me', photoURL: PHOTO, startedAt: NOW, total: 0, device: 'wide', roundStartedAt: Date.now() })
  beforeEach(() => seed({ challenges: { ABCDE: saved({ createdBy: 'luke' }) } }))
  const guess = { lat: 1.5, lng: 2, distanceKm: 1200.5, score: 2744 }

  test('a whole game, as the game saves it', async () => {
    expect(await update(mine, start(), who)).toBe(true)
    expect(await update('checks/ABCDE/me/0', { startedAt: NOW }, who)).toBe(true)
    const rounds = [guess, { timedOut: true, score: 0 }, { ...guess, score: 1372, distanceScore: 2744, seconds: 130, multiplier: 0.5 }]
    let total = 0
    for (const [i, entry] of rounds.entries()) {
      total += entry.score
      expect(await update(mine, { [`rounds/${i}`]: entry, total, roundStartedAt: null }, who)).toBe(true)
      if (i < 2) expect(await update(mine, { name: 'me', photoURL: PHOTO, roundStartedAt: Date.now() }, who)).toBe(true)
    }
    expect(await update(mine, { finishedAt: NOW }, who)).toBe(true)
    expect(await update(mine, { 'rounds/2': guess }, who)).toBe(false)
  })
  test('a round from the older scoring, with its bonuses and penalties', async () => {
    await update(mine, start(), who)
    const entry = { ...guess, score: 2500, distanceScore: 2744, countryPenalty: 200, continentPenalty: 300, latitudeBonus: 256, latitudeOff: 6.1 }
    expect(await update(mine, { 'rounds/0': entry, total: 2500, roundStartedAt: null }, who)).toBe(true)
  })
  test.each([
    ['a total that is not its rounds added up', { total: 25000 }],
    ['a round past the last', { 'rounds/3': guess, total: guess.score }],
    ['a round with anything but numbers', { 'rounds/0': { ...guess, note: 'x' }, total: guess.score }],
    ['a round with a text for a number', { 'rounds/0': { ...guess, seconds: 'x' }, total: guess.score }],
    ['finishing before the last round', { finishedAt: NOW }],
    ['anything the game never saves', { extra: 'x' }],
    ['someone else\'s name', { name: 'luke' }],
  ])('refuses %s', async (_, values) => {
    expect(await update(mine, start(), who)).toBe(true)
    expect(await update(mine, values, who)).toBe(false)
  })
  test("a photo only from Google, so a picture can't report who looked at it", async () => {
    const photoURL = 'https://elsewhere.example/me.gif'
    expect(await update(mine, { ...start(), photoURL }, { uid: 'me', claims: { picture: photoURL } })).toBe(false)
    expect(await update(mine, { ...start(), photoURL: null }, who)).toBe(true)
  })
  test("nobody writes another player's result", async () =>
    expect(await update('challenges/ABCDE/results/luke', { name: 'me', total: 0 })).toBe(false))
})

describe('playing a long one', () => {
  const mine = 'challenges/ABCDE/results/me'
  const round = (i, score = 100) => ({ [`rounds/${i}`]: { lat: 1, lng: 2, distanceKm: 3, score } })
  const play = (i, { score = 100, total = (i + 1) * 100, played = i + 1 } = {}) => update(mine, { ...round(i, score), total, played, roundStartedAt: null })
  const begin = async (rounds) => {
    await seed({ challenges: { ABCDE: saved({ createdBy: 'luke', settings: settings({ rounds }), locations: places(rounds) }) } })
    expect(await update(mine, { name: 'me', startedAt: NOW, total: 0, device: 'wide', roundStartedAt: Date.now() })).toBe(true)
  }
  test('a whole game of 30 rounds', async () => {
    await begin(30)
    for (let i = 0; i < 30; i++) {
      if (i === 29) expect(await update(mine, { finishedAt: NOW })).toBe(false)
      expect(await play(i)).toBe(true)
      expect(await update(`checks/ABCDE/me/${i}`, { startedAt: NOW })).toBe(true)
      expect(await update(mine, { name: 'me', roundStartedAt: Date.now() })).toBe(true)
    }
    expect(await play(30)).toBe(false)
    expect(await update(mine, { finishedAt: NOW })).toBe(true)
  })
  test('refuses points that no round earned', async () => {
    await begin(12)
    expect(await play(0)).toBe(true)
    for (const values of [
      { total: 5000 }, { played: 2 }, { played: 2, total: 200 }, { played: 0 },
      { ...round(1), total: 300, played: 2 }, { ...round(1), total: 200 }, { ...round(1), total: 200, played: 3 },
      { ...round(2), total: 200, played: 2 }, { ...round(0), total: 200, played: 2 }, { ...round(1), ...round(2), total: 300, played: 3 },
      { played: null }, { played: null, total: 200 },
    ]) expect([values, await update(mine, values)]).toEqual([values, false])
    expect(await set(`${mine}/played`, null)).toBe(false)
    expect(await play(1)).toBe(true)
  })
  test('a round taken out again can\'t be played twice', async () => {
    await begin(12)
    await play(0)
    await play(1)
    await set(`${mine}/rounds/1`, null)
    expect(await play(1, { score: 5000, total: 5200, played: 2 })).toBe(false)
    expect(await play(1, { score: 5000, total: 5200, played: 3 })).toBe(false)
  })
  test('a short one has no count of its own', async () => {
    await begin(10)
    expect(await play(0)).toBe(false)
    expect(await update(mine, { ...round(0), total: 100 })).toBe(true)
  })
  test('one of 2 rounds ends after 2', async () => {
    await begin(2)
    expect(await update(mine, { ...round(0), total: 100 })).toBe(true)
    expect(await update(mine, { finishedAt: NOW })).toBe(false)
    expect(await update(mine, { ...round(1), total: 200 })).toBe(true)
    expect(await update(mine, { ...round(2), total: 300 })).toBe(false)
    expect(await update(mine, { finishedAt: NOW })).toBe(true)
  })
})

test('a challenge from before these checks can still be played', async () => {
  const old = { createdBy: 'luke', closesAt: Date.now() + HOUR, settings: { rounds: 3, timeLimit: 0, region: 'world' }, locations: places(3), leftover: 1 }
  await seed({ challenges: { ABCDE: old } })
  expect(await update('challenges/ABCDE/results/me', { name: 'me', startedAt: NOW, total: 0, roundStartedAt: Date.now() })).toBe(true)
})

describe('the dailies', () => {
  const today = latestDay()
  const daily = (day, change) => ({
    name: dailyName(day), daily: day, createdBy: 'me', createdAt: NOW, closesAt: boardCloses(day),
    settings: { ...DAILY_SETTINGS, scoring: 7 }, locations: places(5), ...change,
  })

  test("today's is taken as the game saves it", async () => expect(await set(`challenges/${dailyCode(today)}`, daily(today))).toBe(true))
  test.each(TRACK_IDS)("today's %s is taken as the game saves it, with its places saved ahead", async (track) => {
    const { settings } = TRACKS[track]
    const code = dailyCode(today, track)
    expect(await set(`dailyAhead/${code}`, ahead(today, { locations: places(settings.rounds) }))).toBe(true)
    expect(await set(`challenges/${code}`, daily(today, { name: dailyName(today, track), settings: { ...settings, scoring: 8 }, locations: places(settings.rounds) }))).toBe(true)
  })
  test("a track with another's settings or number of places is refused", async () => {
    expect(await set(`challenges/${dailyCode(today, 'hare')}`, daily(today, { name: dailyName(today, 'hare') }))).toBe(false)
    expect(await set(`dailyAhead/${dailyCode(today, 'tortoise')}`, ahead(today))).toBe(false)
  })
  test("yesterday's too, while it's still that day somewhere", async () => {
    const day = previousDay(today)
    expect(await set(`challenges/${dailyCode(day)}`, daily(day))).toBe(boardCloses(day) > Date.now())
  })
  test('one for a later day is refused, whatever it says', async () => {
    const later = '2027-03-01'
    expect(await set(`challenges/${dailyCode(later)}`, daily(later))).toBe(false)
    expect(await set(`challenges/${dailyCode(later)}`, daily(today))).toBe(false)
  })
  test.each([['another name', { name: 'Anything' }], ['a made-up day', { daily: 'soon' }], ['another closing time', { closesAt: boardCloses(today) - HOUR }]])(
    'one with %s is refused', async (_, change) => expect(await set(`challenges/${dailyCode(today)}`, daily(today, change))).toBe(false))
  describe.each(['dailyAhead', 'soloDaily'])('places in %s', (list) => {
    const day = nextDay(today)
    test('are taken for the next day, once', async () => {
      // Too early in the first hours of a day in the first time zone: the game starts from the player's own day.
      const near = dayStarts(day) <= Date.now() + 45 * HOUR ? day : today
      expect(await set(`${list}/${dailyCode(near)}`, ahead(near))).toBe(true)
      expect(await set(`${list}/${dailyCode(near)}`, ahead(near))).toBe(false)
    })
    test('are refused for any other day', async () => {
      expect(await set(`${list}/${dailyCode('2027-03-01')}`, ahead(today))).toBe(false)
      expect(await set(`${list}/${dailyCode('2027-03-01')}`, ahead('2027-03-01'))).toBe(false)
    })
    test('must be places, and nothing else', async () => {
      expect(await set(`${list}/${dailyCode(today)}`, ahead(today, { locations: ['x'] }))).toBe(false)
      expect(await set(`${list}/${dailyCode(today)}`, ahead(today, { locations: places(4) }))).toBe(false)
      expect(await set(`${list}/${dailyCode(today)}`, ahead(today, { locations: places(6) }))).toBe(false)
      expect(await set(`${list}/${dailyCode(today)}`, ahead(today, { extra: 'x' }))).toBe(false)
    })
    test('are hidden until their day', async () => {
      await seed({ [list]: { [dailyCode(day)]: { ...ahead(day), opensAt: Date.now() + 21 * HOUR } } })
      expect(await reads(`${list}/${dailyCode(day)}`)).toBe(false)
      expect(await reads(`${list}/${dailyCode(day)}/ready`)).toBe(true)
    })
  })
})

describe('your daily and streak', () => {
  const today = latestDay()
  const mine = `soloResults/me/${dailyCode(today)}`
  test('a round holds numbers only', async () => {
    await seed({ soloDaily: { [dailyCode(today)]: { opensAt: dayStarts(today) } } })
    expect(await update(mine, { day: today, startedAt: NOW, total: 0, scoring: 7, timeLimit: 300, speed: false, roundStartedAt: 5 })).toBe(true)
    expect(await update(mine, { 'rounds/0': { lat: 1, lng: 1, score: 10, distanceKm: 5000, note: 'x' }, total: 10 })).toBe(false)
    expect(await update(mine, { 'rounds/0': { lat: 1, lng: 1, score: 10, distanceKm: 5000 }, total: 10, roundStartedAt: null, pausedAfter: null })).toBe(true)
  })
  test.each(['hare', 'tortoise'])('%s can be played to the end, with its own settings only', async (track) => {
    const code = dailyCode(today, track)
    const { rounds, timeLimit, speed } = TRACKS[track].settings
    expect(await set(`soloDaily/${code}`, ahead(today, { locations: places(rounds + 1) }))).toBe(false)
    expect(await set(`soloDaily/${code}`, ahead(today, { locations: places(rounds) }))).toBe(true)
    const start = { day: today, startedAt: NOW, total: 0, scoring: 8, timeLimit, speed, roundStartedAt: 5 }
    expect(await update(`soloResults/me/${code}`, { ...start, timeLimit: 300 })).toBe(false)
    expect(await update(`soloResults/me/${code}`, { ...start, speed: !speed })).toBe(false)
    expect(await update(`soloResults/me/${code}`, start)).toBe(true)
    for (let i = 0; i < rounds; i++) {
      expect(await update(`soloResults/me/${code}`, { finishedAt: NOW })).toBe(false)
      expect(await update(`soloResults/me/${code}`, { [`rounds/${i}`]: { timedOut: true, score: 0 }, roundStartedAt: null })).toBe(true)
    }
    expect(await update(`soloResults/me/${code}`, { [`rounds/${rounds}`]: { timedOut: true, score: 0 } })).toBe(false)
    expect(await update(`soloResults/me/${code}`, { finishedAt: NOW })).toBe(true)
  })
  test('Hare and Tortoise have streaks of their own, which others can see', async () => {
    const streak = { count: 1, best: 1, lastDay: today }
    expect(await update('players/me', { 'streaks/hare': streak })).toBe(true)
    expect(await update('players/me', { 'streaks/tortoise': streak })).toBe(true)
    expect(await update('players/me', { 'streaks/other': streak })).toBe(false)
    expect(await update('players/me', { 'streaks/hare': { ...streak, best: 9999 } })).toBe(false)
    expect(await reads('players/me/streaks/hare', { uid: 'luke' })).toBe(true)
  })
  test("a streak can't be longer than there have been dailies", async () => {
    expect(await update('players/me', { streak: { count: 1, best: 1, lastDay: today } })).toBe(true)
    expect(await update('players/me', { streak: { count: 9999, best: 9999, lastDay: today } })).toBe(false)
    expect(await update('players/me', { streak: { count: 1, best: 1, lastDay: today, note: 'x' } })).toBe(false)
    const played = Date.now() - 60 * 60 * 1000 // a badge has the date of its game, never one to come
    expect(await update('players/me', { 'badges/spot-on': Date.now() + 60 * 60 * 1000 })).toBe(false)
    expect(await update('players/me', { 'badges/spot-on': played })).toBe(true)
    expect(await update('players/me', { 'badges/spot-on': played - 1 })).toBe(false)
  })
})

describe("a daily's streak, saved with its result", () => {
  const today = latestDay()
  const path = (day) => `challenges/${dailyCode(day)}/results/me`
  const rounds = (n) => Array(n).fill({ timedOut: true, score: 0 })
  const board = (day, result) => ({ challenges: { [dailyCode(day)]: saved({
    name: dailyName(day), daily: day, closesAt: boardCloses(day), settings: { ...DAILY_SETTINGS, scoring: 8 }, locations: places(5), results: { me: { name: 'me', total: 0, ...result } },
  }) } })
  test.each([['while the board is open', today], ['after it has closed', FIRST_DAILY]])('is added once to a finished one, %s', async (_, day) => {
    const mine = path(day)
    await seed(board(day, { rounds: rounds(5), finishedAt: 5 }))
    expect(await update(mine, { streak: 3 }, { uid: 'luke' })).toBe(false)
    for (const streak of [0, 1.5, 'x', 9999]) expect(await update(mine, { streak })).toBe(false)
    expect(await update(mine, { streak: 3, total: 5 })).toBe(false)
    expect(await update(mine, { streak: 3 })).toBe(true)
    expect(await update(mine, { streak: 4 })).toBe(false)
    expect(await update(mine, { streak: null })).toBe(false)
  })
  test('is refused before every round is played', async () => {
    await seed(board(FIRST_DAILY, { rounds: rounds(4) }))
    expect(await update(path(FIRST_DAILY), { streak: 3 })).toBe(false)
  })
  test('is refused on any other challenge', async () => {
    await seed({ challenges: { ABCDE: saved({ results: { me: { name: 'me', total: 0, rounds: rounds(3), finishedAt: 5 } } }) } })
    expect(await update('challenges/ABCDE/results/me', { streak: 3 })).toBe(false)
  })
})

describe('bug reports and feature requests', () => {
  const report = (change) => ({ kind: 'bug', text: 'It broke', name: 'me', at: NOW, browser: 'Chrome', size: '800x600', ...change })
  const boss = { uid: 'boss' }
  test('are sent once each, and read by their sender and the owner only', async () => {
    expect(await update('feedback/me/r1', report())).toBe(true)
    expect(await update('feedback/me/r1', report({ text: 'Changed' }))).toBe(false)
    expect(await reads('feedback/me')).toBe(true)
    expect(await reads('feedback/me', { uid: 'luke' })).toBe(false)
    expect(await reads('feedback')).toBe(false)
    expect(await reads('feedback', boss)).toBe(true)
  })
  test.each([
    ['too long', { text: 'x'.repeat(2001) }], ['empty', { text: '' }], ['under another name', { name: 'luke' }], ['of another kind', { kind: 'x' }],
    ['already done', { done: NOW }], ['with anything extra', { extra: 'x' }],
  ])('are refused %s', async (_, change) => expect(await update('feedback/me/r1', report(change))).toBe(false))
  test('stop at 99, and need a Google sign-in as yourself', async () => {
    expect(await update('feedback/me/r100', report())).toBe(false)
    expect(await update('feedback/luke/r1', report())).toBe(false)
    expect(await update('feedback/me/r1', report(), {})).toBe(false)
    expect(await update('feedback/me/r1', report(), { uid: 'me', claims: { provider: 'anonymous' } })).toBe(false)
  })
  test('only the owner marks one done, and never one its sender has deleted', async () => {
    await update('feedback/me/r1', report())
    expect(await update('feedback/me/r1', { done: NOW })).toBe(false)
    expect(await update('feedback/me/r1', { done: NOW }, boss)).toBe(true)
    expect(await update('feedback/me/r1', { done: null }, boss)).toBe(true)
    expect(await set('feedback/me', null)).toBe(true)
    expect(await update('feedback/me/r1', { done: NOW }, boss)).toBe(false)
  })
})

describe('private parts', () => {
  test.each(['', 'admins', 'admins/me', 'challenges', 'checks', 'pageViews', 'singlePlayer', 'soloResults', 'stats', 'players/luke', 'myChallenges/luke'])(
    '"%s" is closed to other players', async (path) => {
      expect(await reads(path)).toBe(false)
      expect(await set(path, { me: true })).toBe(false)
    })
  test.each(['challenges', 'checks', 'pageViews', 'stats'])('the owner can read %s', async (path) => expect(await reads(path, { uid: 'boss' })).toBe(true))
})
