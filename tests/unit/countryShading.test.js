import { describe, expect, test } from 'vitest'
import { greyCountryAt } from '../../src/lib/countryShading'

const CHAD = { lat: 15, lng: 19 }
const KENYA = { lat: 0, lng: 37.5 }
const CHINA = { lat: 35, lng: 105 }
const MID_ATLANTIC = { lat: 30, lng: -40 }

describe('a click on the guess map', () => {
  test('in a grey country names the country', async () => {
    expect(await greyCountryAt(CHAD, { region: 'world', movement: 'move' })).toBe('Chad')
  })
  test('in a playable country is allowed', async () => {
    expect(await greyCountryAt(KENYA, { region: 'world', movement: 'move' })).toBeNull()
  })
  test('in open water is allowed, so coastal guesses still count', async () => {
    expect(await greyCountryAt(MID_ATLANTIC, { region: 'world', movement: 'move' })).toBeNull()
    expect(await greyCountryAt({ lat: 55.73, lng: -5.73 }, { region: 'world', movement: 'move' })).toBeNull() // off Kintyre
  })
  test('follows the mode: No move opens up more countries', async () => {
    expect(await greyCountryAt(CHINA, { region: 'world', movement: 'move' })).toBe('China')
    expect(await greyCountryAt(CHINA, { region: 'world', movement: 'none' })).toBeNull()
  })
  test('follows the region', async () => {
    expect(await greyCountryAt({ lat: 39.5, lng: -105 }, { region: 'usa', movement: 'move' })).toBeNull() // Colorado
    expect(await greyCountryAt({ lat: 55, lng: -105 }, { region: 'usa', movement: 'move' })).toBe('Canada')
    expect(await greyCountryAt({ lat: 51, lng: 10 }, { region: 'europe', movement: 'move' })).toBeNull() // Germany
    expect(await greyCountryAt({ lat: 32, lng: -6 }, { region: 'europe', movement: 'move' })).toBe('Morocco')
    expect(await greyCountryAt({ lat: 46, lng: 2 }, { region: 'africa', movement: 'move' })).toBe('France')
    expect(await greyCountryAt(KENYA, { region: 'asia', movement: 'move' })).toBe('Kenya')
  })
  test('works across the date line', async () => {
    expect(await greyCountryAt({ lat: 66, lng: -175 }, { region: 'world', movement: 'move' })).toBeNull() // Russia's far east
    expect(await greyCountryAt({ lat: 66, lng: -175 }, { region: 'usa', movement: 'move' })).toBe('Russia')
  })
  test('on Antarctica is allowed, as it is never shaded', async () => {
    expect(await greyCountryAt({ lat: -80, lng: 0 }, { region: 'world', movement: 'move' })).toBeNull()
  })
})
