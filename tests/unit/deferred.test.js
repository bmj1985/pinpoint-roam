// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest'
import { fetchWithRetries } from '../../src/lib/deferred'

const offline = () => Promise.reject(new Error('Failed to fetch'))
let clock
let options
beforeEach(() => {
  sessionStorage.clear()
  clock = 1_000_000
  options = { wait: vi.fn(async () => {}), reload: vi.fn(), now: () => clock }
})

test('screens that arrive are passed on, with nothing tried again', async () => {
  const fetchScreens = vi.fn(async () => 'screens')
  expect(await fetchWithRetries(fetchScreens, options)).toBe('screens')
  expect(fetchScreens).toHaveBeenCalledTimes(1)
  expect(options.reload).not.toHaveBeenCalled()
})

test('a connection that comes back is enough', async () => {
  const fetchScreens = vi.fn(async () => 'screens').mockImplementationOnce(offline).mockImplementationOnce(offline)
  expect(await fetchWithRetries(fetchScreens, options)).toBe('screens')
  expect(options.reload).not.toHaveBeenCalled()
})

test("if they never come, the page loads again, but doesn't go on doing so", async () => {
  await expect(fetchWithRetries(offline, options)).rejects.toThrow('Failed to fetch')
  expect(options.reload).toHaveBeenCalledTimes(1)
  await expect(fetchWithRetries(offline, options)).rejects.toThrow()
  expect(options.reload).toHaveBeenCalledTimes(1)
  clock += 61_000
  await expect(fetchWithRetries(offline, options)).rejects.toThrow()
  expect(options.reload).toHaveBeenCalledTimes(2)
})
