import { afterEach, describe, expect, test } from 'vitest'
import { boardCloses, DAILY_SETTINGS, dailyCode, dailyName, dayIn, dayStarts, earliestDay, isDailyCode, latestDay, longDate, nextMidnight, previousDay, dayOfCode, FIRST_DAILY, nameOfCode, nextDay, TRACK_IDS, trackOfCode, TRACKS } from '../../src/lib/daily'
import { CODE_LENGTH, randomCode } from '../../src/lib/codes'

describe('the daily challenge', () => {
  test('World, Move around, 5 rounds of 3 minutes, accuracy only', () =>
    expect(DAILY_SETTINGS).toEqual({ region: 'world', movement: 'move', rounds: 5, timeLimit: 180, speed: false }))

  describe("days follow the player's own time zone", () => {
    const usual = process.env.TZ
    afterEach(() => (usual === undefined ? delete process.env.TZ : (process.env.TZ = usual)))
    test.each([
      ['America/Denver', '2026-12-21T06:59:00Z', '2026-12-20', '2026-12-21T07:00:00.000Z'],
      ['America/Denver', '2026-12-21T07:00:00Z', '2026-12-21', '2026-12-22T07:00:00.000Z'],
      ['America/Chicago', '2026-12-21T06:00:00Z', '2026-12-21', '2026-12-22T06:00:00.000Z'],
      ['Asia/Tokyo', '2026-12-21T15:00:00Z', '2026-12-22', '2026-12-22T15:00:00.000Z'],
      ['Pacific/Kiritimati', '2026-12-20T10:00:00Z', '2026-12-21', '2026-12-21T10:00:00.000Z'],
      ['Asia/Kolkata', '2026-12-20T18:30:00Z', '2026-12-21', '2026-12-21T18:30:00.000Z'],
      // The clocks change: a 25 hour day and a 23 hour one.
      ['America/Denver', '2026-11-01T06:00:00Z', '2026-11-01', '2026-11-02T07:00:00.000Z'],
      ['America/Denver', '2026-03-08T07:00:00Z', '2026-03-08', '2026-03-09T06:00:00.000Z'],
    ])('in %s, %s is %s', (zone, time, day, ends) => {
      process.env.TZ = zone
      expect(dayIn(Date.parse(time))).toBe(day)
      expect(new Date(nextMidnight(Date.parse(time))).toISOString()).toBe(ends)
    })
  })

  test('a board closes once its day is over everywhere', () => {
    expect(new Date(boardCloses('2026-12-21')).toISOString()).toBe('2026-12-22T12:00:00.000Z')
    expect(new Date(boardCloses('2026-07-04')).toISOString()).toBe('2026-07-05T12:00:00.000Z')
  })
  test('the first and the last day it is anywhere', () => {
    const time = Date.parse('2026-12-21T11:00:00Z')
    expect([earliestDay(time), latestDay(time)]).toEqual(['2026-12-20', '2026-12-22'])
  })
  test("a day's mark in the database is still midnight in Chicago, as saved before", () => {
    expect(new Date(dayStarts('2026-12-21')).toISOString()).toBe('2026-12-21T06:00:00.000Z')
    expect(new Date(dayStarts('2026-07-04')).toISOString()).toBe('2026-07-04T05:00:00.000Z')
    expect(new Date(dayStarts('2026-03-08')).toISOString()).toBe('2026-03-08T06:00:00.000Z')
  })

  test('each day has its own code, the same on every device', () => {
    const codes = ['2026-12-20', '2026-12-21', '2027-01-01', '2030-06-15'].map((day) => dailyCode(day))
    expect(new Set(codes).size).toBe(4)
    expect(dailyCode('2026-12-21')).toBe(dailyCode('2026-12-21'))
    for (const code of codes) {
      expect(code).toMatch(/^9[A-HJKMNP-Z2-9]{4}$/)
      expect(code).toHaveLength(CODE_LENGTH)
      expect(isDailyCode(code)).toBe(true)
    }
  })
  test('other challenges never get a daily code', () => {
    for (let i = 0; i < 2000; i++) expect(isDailyCode(randomCode())).toBe(false)
  })
  test('named by its day', () => {
    expect(dailyName('2026-12-21')).toBe('The Daily · Mon, Dec 21')
    expect(dailyName('2027-01-01')).toBe('The Daily · Fri, Jan 1')
  })
  test('dates in full, for headings', () => {
    expect(['2027-01-01', '2026-12-22', '2026-12-23', '2026-12-11'].map(longDate))
      .toEqual(['January 1st, 2027', 'December 22nd, 2026', 'December 23rd, 2026', 'December 11th, 2026'])
  })
  test('the day before', () => {
    expect(previousDay('2026-12-21')).toBe('2026-12-20')
    expect(previousDay('2027-01-01')).toBe('2026-12-31')
    expect(previousDay('2026-03-09')).toBe('2026-03-08')
  })
})

describe('the tracks', () => {
  test('The Daily, Hare and Tortoise, in that order, each with its own settings', () => {
    const usual = { region: 'world', movement: 'move' }
    expect(TRACK_IDS.map((id) => [TRACKS[id].name, TRACKS[id].settings])).toEqual([
      ['The Daily', { ...usual, rounds: 5, timeLimit: 180, speed: false }],
      ['Hare', { ...usual, rounds: 5, timeLimit: 60, speed: true }],
      ['Tortoise', { ...usual, rounds: 3, timeLimit: 1800, speed: false }],
    ])
  })
  test('a code gives back its day, track and name, and no two are the same', () => {
    const codes = new Set()
    let day = FIRST_DAILY
    for (let i = 0; i < 400; i++, day = nextDay(day)) {
      for (const track of TRACK_IDS) {
        const code = dailyCode(day, track)
        codes.add(code)
        expect([code.length, isDailyCode(code), dayOfCode(code), trackOfCode(code)]).toEqual([5, true, day, track])
      }
    }
    expect(codes.size).toBe(1200)
    expect(nameOfCode(dailyCode('2026-12-24', 'tortoise'))).toBe('Tortoise · Thu, Dec 24')
  })
  test('The Daily keeps the codes the daily had before there were tracks', () => expect(dailyCode('2026-12-20')).toBe('9AANP'))
})
