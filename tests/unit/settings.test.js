import { beforeEach, describe, expect, test, vi } from 'vitest'

let kept
let prefers
const load = async () => {
  vi.resetModules()
  return import('../../src/lib/settings')
}
beforeEach(() => {
  kept = {}
  prefers = { matches: false, addEventListener: (_, fn) => (prefers.tell = fn) }
  vi.stubGlobal('localStorage', { getItem: (k) => kept[k] ?? null, setItem: (k, v) => (kept[k] = v) })
  vi.stubGlobal('matchMedia', () => prefers)
})

describe('settings kept on this device', () => {
  test('start as miles, with motion as the device has it', async () => {
    const { reduceMotion, units } = await load()
    expect(units.value).toBe('miles')
    expect(reduceMotion.value).toBe(false)
    prefers.tell({ matches: true })
    expect(reduceMotion.value).toBe(true)
  })
  test('a choice is remembered, and wins over the device', async () => {
    const first = await load()
    first.units.value = 'km'
    prefers.matches = true
    first.reduceMotion.value = false
    const { reduceMotion, units } = await load()
    expect(units.value).toBe('km')
    expect(reduceMotion.value).toBe(false)
  })
  test('damaged or blocked storage falls back to the usual settings, and choices still work', async () => {
    kept['pinpoint-roam:settings'] = '{oops'
    expect((await load()).units.value).toBe('miles')
    vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } })
    const { units } = await load()
    units.value = 'km'
    expect(units.value).toBe('km')
  })
})
