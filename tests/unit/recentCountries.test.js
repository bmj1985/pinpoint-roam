// @vitest-environment happy-dom
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { countriesBefore, recentCountries, rememberCountry } from '../../src/lib/recentCountries'
import { serveOutlines } from '../support/outlines'

beforeEach(() => {
  serveOutlines()
  localStorage.clear()
})

const IN = { France: { lat: 46.5, lng: 2.5 }, Kenya: { lat: 0, lng: 37.5 }, Chad: { lat: 15, lng: 19 }, Brazil: { lat: -10, lng: -52 } }

describe('the countries of your last rounds', () => {
  test('are the last five, whichever games they were in', async () => {
    for (let i = 1; i <= 12; i++) await rememberCountry({ country: `C${i}` }, 'world')
    expect(recentCountries()).toEqual(['C8', 'C9', 'C10', 'C11', 'C12'])
  })
  test('go by the spot when the place has no country saved, as in a challenge', async () => {
    await rememberCountry(IN.Kenya, 'world')
    expect(recentCountries()).toEqual(['Kenya'])
  })
  test('a state in the USA region counts as the United States, not as a country of that name', async () => {
    await rememberCountry({ lat: 33, lng: -83.5, country: 'Georgia' }, 'usa')
    expect(recentCountries()).toEqual(['United States of America'])
  })
  test('damaged storage, or outlines that fail to load, leave nothing out', async () => {
    localStorage.setItem('pinpoint-roam:recent-countries', '{oops')
    expect(recentCountries()).toEqual([])
    await expect(rememberCountry({ lat: NaN, lng: NaN }, 'world')).resolves.toBeUndefined()
  })
})

describe("a new daily's days before", () => {
  test('its last five rounds: the day before, for one of five', async () => {
    const days = { '2026-12-24': { 0: IN.France, 3: IN.Kenya }, '2026-12-23': [IN.Chad] }
    const asked = vi.fn(async (day) => days[day])
    expect((await countriesBefore('2026-12-25', 5, asked)).sort()).toEqual(['France', 'Kenya'])
    expect(asked.mock.calls.flat()).toEqual(['2026-12-24'])
  })
  test('two days of three, though only the latest five rounds count', async () => {
    const asked = vi.fn(async (day) => (day === '2026-12-23' ? [IN.France, IN.Kenya, IN.Chad] : [IN.Brazil, IN.Brazil, IN.Brazil]))
    expect(new Set(await countriesBefore('2026-12-25', 3, asked))).toEqual(new Set(['Brazil', 'Kenya', 'Chad']))
    expect(asked).toHaveBeenCalledTimes(2)
  })
  test('a day that is missing or refused is skipped', async () => {
    const asked = async (day) => {
      if (day === '2026-12-24') throw new Error('Permission denied')
      return null
    }
    expect(await countriesBefore('2026-12-25', 5, asked)).toEqual([])
  })
})
