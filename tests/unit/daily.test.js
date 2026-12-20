import { describe, expect, test } from 'vitest'
import { DAILY_SETTINGS, DAILY_ZONE, dailyCode, dailyCloses, dailyName, dayIn, isDailyCode, previousDay } from '../../src/lib/daily'
import { CODE_LENGTH, randomCode } from '../../src/lib/codes'

describe('the daily challenge', () => {
  test('runs on Chicago days: World, Move around, 5 rounds of 5 minutes, accuracy only', () => {
    expect(DAILY_ZONE).toBe('America/Chicago')
    expect(DAILY_SETTINGS).toEqual({ region: 'world', movement: 'move', rounds: 5, timeLimit: 300, speed: false })
  })
  test.each([
    ['2026-12-21T05:59:00Z', '2026-12-20'],
    ['2026-12-21T06:00:00Z', '2026-12-21'],
    ['2026-07-04T04:59:00Z', '2026-07-03'],
    ['2026-07-04T05:00:00Z', '2026-07-04'],
  ])('%s is %s in Chicago', (time, day) => expect(dayIn(Date.parse(time))).toBe(day))

  test.each([
    ['in winter at 06:00 UTC', '2026-12-20T20:00:00Z', '2026-12-21T06:00:00.000Z'],
    ['in summer at 05:00 UTC', '2026-07-04T12:00:00Z', '2026-07-05T05:00:00.000Z'],
    ['a minute before', '2026-12-21T05:59:00Z', '2026-12-21T06:00:00.000Z'],
    ['when the clocks go back', '2026-11-01T12:00:00Z', '2026-11-02T06:00:00.000Z'],
    ['when the clocks go forward', '2026-03-08T03:00:00Z', '2026-03-08T06:00:00.000Z'],
  ])('closes at midnight in Chicago, %s', (_, now, closes) =>
    expect(new Date(dailyCloses(Date.parse(now))).toISOString()).toBe(closes))

  test('each day has its own code, the same on every device', () => {
    const codes = ['2026-12-20', '2026-12-21', '2027-01-01', '2030-06-15'].map(dailyCode)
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
    expect(dailyName('2026-12-21')).toBe('Daily · Mon, Dec 21')
    expect(dailyName('2027-01-01')).toBe('Daily · Fri, Jan 1')
  })
  test('the day before', () => {
    expect(previousDay('2026-12-21')).toBe('2026-12-20')
    expect(previousDay('2027-01-01')).toBe('2026-12-31')
    expect(previousDay('2026-03-09')).toBe('2026-03-08')
  })
})
