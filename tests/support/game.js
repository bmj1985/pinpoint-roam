import { test as base, expect } from '@playwright/test'

export { expect }

const HOUR = 3_600_000
const PLACE = { panoId: '40,-83', lat: 40, lng: -83 }
const settings = { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 5 }
const round = { lat: 41, lng: -84, distanceKm: 140, score: 4000 }
const finished = (name) => ({ name, startedAt: 1, finishedAt: 2, total: 4000, rounds: [round] })

/** The challenges every test starts out with. */
const challenges = () => ({
  DNE22: { name: 'Finished one', closesAt: Date.now() + HOUR, settings, locations: [PLACE], results: { me: finished('Test Player'), luke: finished('Luke') } },
  NEW22: { name: 'New one', closesAt: Date.now() + 2 * HOUR, settings, locations: [PLACE] },
  MDW22: {
    name: 'Halfway there', closesAt: Date.now() + 3 * HOUR, settings: { ...settings, rounds: 2, timeLimit: 300 }, locations: [PLACE, PLACE],
    results: { me: { name: 'Test Player', startedAt: 1, total: 4000, roundStartedAt: Date.now() - 60_000, rounds: [round] } },
  },
  SHT22: { name: 'Closed one', closesAt: Date.now() - HOUR, settings, locations: [PLACE], results: { luke: finished('Luke') } },
})

export const test = base.extend({
  /** Everything the game sent to the daily counters, added up, e.g. { games: 1 }. */
  counted: async ({}, use) => use({}),

  page: async ({ page, baseURL, counted }, use) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    // Nothing may leave this computer.
    await page.route((url) => url.origin !== baseURL, async (route) => {
      const request = route.request()
      if (!request.url().startsWith('https://stats.test/')) {
        errors.push(`tried to reach ${request.url()}`)
        return route.abort()
      }
      for (const [key, value] of Object.entries(request.postDataJSON())) counted[key] = (counted[key] ?? 0) + value['.sv'].increment
      await route.fulfill({ status: 204 })
    })
    await page.addInitScript((data) => {
      if (!sessionStorage.getItem('test:database')) sessionStorage.setItem('test:database', JSON.stringify({ data, log: [] }))
    }, { challenges: challenges() })
    await use(page)
    expect(errors).toEqual([])
  },
})

export const tab = (page, name) => page.getByRole('tab', { name })
export const path = (page) => new URL(page.url()).pathname
export const database = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('test:database')))

/** Starts a single player game from the start screen. */
export async function startGame(page, { rounds = '3', time = 'No limit' } = {}) {
  await page.getByLabel('Rounds').selectOption(rounds)
  await page.getByLabel('Time per round').selectOption(time)
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByTestId('street-view')).toBeVisible()
}

/** Places a pin in the middle of the guess map and guesses. */
export async function guess(page) {
  await page.getByTitle('Click to enlarge the map').click()
  await page.getByTestId('map').click()
  await page.getByRole('button', { name: 'Guess', exact: true }).click()
}

export const pano = (page) => page.getByTestId('street-view').getAttribute('data-pano')

/** What the round's clock shows, in seconds. */
export async function clock(page) {
  const text = await page.locator('header', { hasText: '⏱' }).innerText()
  const [, minutes, seconds] = text.match(/⏱\s*(\d+):(\d+)/)
  return minutes * 60 + Number(seconds)
}
