// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest'
import { loadGoogleMaps } from '../../src/lib/googleMaps'
import { warmUp } from '../../src/lib/warmUp'
import { serveOutlines } from '../support/outlines'

vi.mock('../../src/lib/googleMaps')
const importLibrary = vi.fn(async () => ({}))
beforeEach(() => {
  serveOutlines()
  importLibrary.mockClear()
  loadGoogleMaps.mockResolvedValue({ importLibrary })
})

test("fetches every library a round uses, and makes no map or viewer, which Google would count", async () => {
  const made = vi.fn()
  importLibrary.mockImplementation(async () => ({ Map: made, StreetViewPanorama: made }))
  await warmUp({ region: 'world', movement: 'move' })
  expect(importLibrary.mock.calls.flat().sort()).toEqual(['core', 'geometry', 'maps', 'marker', 'streetView'])
  expect(made).not.toHaveBeenCalled()
})
test('never fails, so nothing on screen has to deal with it', async () => {
  loadGoogleMaps.mockRejectedValue(new Error('offline'))
  vi.stubGlobal('fetch', async () => { throw new Error('offline') })
  await expect(warmUp({ region: 'asia', movement: 'none' })).resolves.toBeDefined()
})
test('famous places have no grey countries to fetch', async () => {
  const fetched = vi.fn()
  vi.stubGlobal('fetch', fetched)
  await warmUp({ region: 'famous', movement: 'move' })
  expect(fetched).not.toHaveBeenCalled()
})
