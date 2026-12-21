import { beforeEach, describe, expect, test, vi } from 'vitest'

let kept
const load = async () => {
  vi.resetModules()
  return import('../../src/lib/settings')
}
beforeEach(() => {
  kept = {}
  vi.stubGlobal('localStorage', { getItem: (k) => kept[k] ?? null, setItem: (k, v) => (kept[k] = v) })
})

describe('settings kept on this device', () => {
  test('start as miles', async () => expect((await load()).units.value).toBe('miles'))
  test('a choice is remembered', async () => {
    (await load()).units.value = 'km'
    expect((await load()).units.value).toBe('km')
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
