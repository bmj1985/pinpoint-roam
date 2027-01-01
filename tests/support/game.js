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
  NEW22: { name: 'New one', createdBy: 'me', closesAt: Date.now() + 2 * HOUR, settings, locations: [PLACE] },
  MDW22: {
    name: 'Halfway there', closesAt: Date.now() + 3 * HOUR, settings: { ...settings, rounds: 2, timeLimit: 300 }, locations: [PLACE, PLACE],
    results: { me: { name: 'Test Player', startedAt: 1, total: 4000, roundStartedAt: Date.now() - 60_000, rounds: [round] } },
  },
  SHT22: { name: 'Closed one', closesAt: Date.now() - HOUR, settings, locations: [PLACE], results: { luke: finished('Luke') } },
})
/** The list of challenges a player created or joined, as the game and the one-time fill save it. */
const listOf = (uid, all) => Object.fromEntries(
  Object.entries(all).filter(([code, c]) => !code.startsWith('9') && (c.createdBy === uid || c.results?.[uid])).map(([code, c]) => [code, c.closesAt]))

export const test = base.extend({
  /** Who's playing: 'player', 'admin' or 'signed-out'. Set with test.use. */
  as: ['player', { option: true }],
  /** More for the database, by path, e.g. { challenges: { CODE2: … } }. Set with test.use. */
  data: [{}, { option: true }],
  /** Today's Google loads and limit, e.g. { maps: 300, limit: { day, loads: 755, used: 310 } }. Set with test.use. */
  loads: [{}, { option: true }],

  /** Everything the game sent to the daily counters, added up, e.g. { games: 1 }. */
  counted: async ({}, use) => use({}),

  page: async ({ page, baseURL, counted, as, data, loads }, use) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    // Nothing may leave this computer.
    await page.route((url) => url.origin !== baseURL, async (route) => {
      const request = route.request()
      if (!request.url().startsWith('https://stats.test/')) {
        errors.push(`tried to reach ${request.url()}`)
        return route.abort()
      }
      // Today's loads and their limit, which the game reads to see if Google's daily limit is used up.
      const read = request.method() === 'GET' && request.url().match(/\/stats\/(?:daily\/[\d-]+\/(?=maps|viewers)|(?=limit))(\w+)\.json$/)
      if (read) return route.fulfill({ json: loads[read[1]] ?? null })
      for (const [key, value] of Object.entries(request.postDataJSON())) counted[key] = (counted[key] ?? 0) + value['.sv'].increment
      await route.fulfill({ status: 204 })
    })
    await page.addInitScript(({ data, as }) => {
      if (sessionStorage.getItem('test:database')) return // a reload
      sessionStorage.setItem('test:database', JSON.stringify({ data, log: [] }))
      sessionStorage.setItem(`test:${as}`, 'yes')
    }, { as, data: (() => {
      const all = { ...challenges(), ...data.challenges }
      return { myChallenges: { me: listOf('me', all) }, ...data, challenges: all }
    })() })
    await use(page)
    expect(errors).toEqual([])
  },
})

export const tab = (page, name) => page.getByRole('tab', { name })
export const path = (page) => new URL(page.url()).pathname
export const database = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('test:database')))

/** A setting's dropdown, by the words in front of it. */
export const field = (page, name) => page.locator('label', { hasText: new RegExp(`^\\s*${name}`) }).locator('select, input[type=number]')

/** The "Time per round" box, in minutes, and the "No limit" switch beside it. */
export const minutesBox = (page) => page.getByRole('spinbutton', { name: 'Minutes per round' })
export const secondsBox = (page) => page.getByRole('spinbutton', { name: 'Seconds per round' })
export const unit = (page) => page.getByRole('combobox', { name: 'Unit of time' })
export const noLimit = (page) => page.getByRole('checkbox', { name: 'No limit' })

/** The button on the Challenge tab that shows and hides the new challenge form. */
export const newChallenge = (page) => page.getByRole('button', { name: 'Create a new challenge' })

/** Opens the new challenge form, which starts out closed. */
export async function openNewChallenge(page) {
  await newChallenge(page).click()
  await expect(page.getByRole('button', { name: 'Create challenge' })).toBeVisible()
}

/** Sets the time per round: a number of minutes, or '' for no limit. */
export async function setMinutes(page, minutes) {
  await noLimit(page).setChecked(!minutes)
  if (minutes) await minutesBox(page).fill(String(minutes))
}

/** Starts a single player game from the start screen. */
/**
 * Waits until the game stops looking for places (Street View lookups stop
 * coming), as a search ahead of time can take a moment: near a land border
 * it fetches the exact borders first.
 */
export async function lookupsSettled(page) {
  const count = () => page.evaluate(() => window.testMaps?.lookups ?? 0)
  let last = -1
  await expect.poll(async () => {
    const now = await count()
    const still = now === last
    last = now
    return still
  }, { intervals: [250] }).toBe(true)
}

export async function startGame(page, { rounds = '3', minutes = '', movement, scoring, region } = {}) {
  if (region) await field(page, 'Region').selectOption(region)
  if (movement) await field(page, 'Movement').selectOption(movement)
  await field(page, 'Rounds').fill(rounds)
  await setMinutes(page, minutes)
  if (scoring) await field(page, 'Scoring').selectOption(scoring)
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByTestId('street-view')).toBeVisible()
}

/** Places a pin on the guess map: in the middle, or at a { lat, lng }. */
export async function placePin(page, pin) {
  await page.evaluate((p) => (window.testMaps.pin = p), pin)
  await page.getByTitle('Click to enlarge the map').click()
  await page.getByTestId('map').click()
}

/** Places a pin and guesses. */
export async function guess(page, pin) {
  await placePin(page, pin)
  await page.getByRole('button', { name: 'Guess', exact: true }).click()
}

/** Where the round really is. */
export async function answer(page) {
  const [lat, lng] = (await pano(page)).split(',').map(Number)
  return { lat, lng }
}

/**
 * Lays the page out as on Windows, whose system font has taller lines than a
 * Mac's. The letters are Arial's (or its Linux twin's), with Segoe UI's line height.
 */
export const useTallFont = (page) => page.addInitScript(() => {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(`
    @font-face { font-family: tall; src: local('Arial'), local('Liberation Sans'); ascent-override: 107.9%; descent-override: 25.1%; line-gap-override: 0%; }
    :root { --font-sans: tall !important; }`)
  document.adoptedStyleSheets = [sheet]
})

/** Nothing sticks out sideways, so a phone doesn't scroll left and right. */
export const expectFits = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

export const pano = (page) => page.getByTestId('street-view').getAttribute('data-pano')

/** What the round's clock shows, in seconds. */
export async function clock(page) {
  const text = await page.locator('header', { hasText: '⏱' }).innerText()
  const parts = text.match(/⏱\s*([\d:]+)/)[1].split(':').map(Number)
  return parts.reduce((total, n) => total * 60 + n, 0)
}
