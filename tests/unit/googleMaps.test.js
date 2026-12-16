import { beforeEach, expect, test, vi } from 'vitest'

/** Loads the real loader with a fake page: `script` is the tag it adds. */
let script
async function load(key) {
  vi.resetModules()
  script = null
  if (key) vi.stubEnv('VITE_GOOGLE_MAPS_KEY', key)
  vi.stubGlobal('window', {})
  vi.stubGlobal('document', { createElement: () => ({}), head: { append: vi.fn((s) => (script = s)) } })
  return (await import('../../src/lib/googleMaps')).loadGoogleMaps
}
beforeEach(() => (script = null))

test('a missing key says what to do', async () => {
  const loadGoogleMaps = await load()
  await expect(loadGoogleMaps()).rejects.toThrow('VITE_GOOGLE_MAPS_KEY is missing')
})

test('the script is added once, however many screens ask', async () => {
  const loadGoogleMaps = await load('test-key')
  const asked = [loadGoogleMaps(), loadGoogleMaps()]
  expect(document.head.append).toHaveBeenCalledTimes(1)
  const url = new URL(script.src)
  expect(url.searchParams.get('key')).toBe('test-key')
  window.google = { maps: { importLibrary: () => {} } }
  window[url.searchParams.get('callback')]()
  expect(await Promise.all(asked)).toEqual([window.google.maps, window.google.maps])
  expect(await loadGoogleMaps()).toBe(window.google.maps)
})

test('after a failure it can be tried again', async () => {
  const loadGoogleMaps = await load('test-key')
  const first = loadGoogleMaps()
  script.onerror()
  await expect(first).rejects.toThrow('Failed to load the Google Maps JavaScript API.')
  loadGoogleMaps()
  expect(document.head.append).toHaveBeenCalledTimes(2)
})
