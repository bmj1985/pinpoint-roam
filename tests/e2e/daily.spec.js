import { database, expect, test } from '../support/game.js'
import { DAILY_SETTINGS, dailyCloses, dailyCode, dailyName, dayIn, previousDay } from '../../src/lib/daily.js'

const PLACE = { panoId: 'luke,1', lat: 10, lng: 20 }
const today = dayIn()
const yesterday = previousDay(today)
const daily = (day, results = {}) => ({
  [dailyCode(day)]: {
    name: dailyName(day), daily: day, createdBy: 'luke', closesAt: dailyCloses(Date.parse(`${day}T18:00:00Z`)),
    settings: { ...DAILY_SETTINGS, scoring: 7 }, locations: Array(5).fill(PLACE), results,
  },
})
const card = (page) => page.getByRole('group', { name: "Today's daily" })
const round = { lat: 11, lng: 20, distanceKm: 110, score: 4700 }
const finished = (name) => ({ name, startedAt: 1, finishedAt: 2, total: 23500, rounds: Array(5).fill(round) })

test('the first to open today\'s daily finds its places and saves them under the day\'s code', async ({ page }) => {
  await page.goto('/')
  await expect(card(page)).toContainText('World · Move around · 5 rounds · 5 min per round')
  await card(page).getByRole('button', { name: "Play today's daily" }).click()
  const code = dailyCode(today)
  await expect(page).toHaveURL(`/c/${code}`)
  await expect(page.getByRole('heading', { name: dailyName(today) })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
  await expect(page.getByText('Challenge ready!')).toHaveCount(0)
  const saved = (await database(page)).data.challenges[code]
  expect(saved).toMatchObject({ daily: today, name: dailyName(today), createdBy: 'me', settings: { ...DAILY_SETTINGS, scoring: 7 } })
  expect(saved.closesAt).toBe(dailyCloses())
  expect(saved.locations).toHaveLength(5)
})

test.describe('once someone has opened it', () => {
  test.use({ data: { challenges: { ...daily(today), ...daily(yesterday, { luke: finished('Luke Smith') }) } } })

  test('everyone else plays the same places', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    const saved = (await database(page)).data.challenges[dailyCode(today)]
    expect(saved.createdBy).toBe('luke')
    expect(saved.locations[0]).toEqual(PLACE)
  })

  test('it is not listed again under open challenges', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Join: New one' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Join: Daily/ })).toHaveCount(0)
  })

  test("yesterday's final board is a tap away, with no Rematch", async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Yesterday's results" }).click()
    await expect(page).toHaveURL(`/c/${dailyCode(yesterday)}`)
    await expect(page.getByText('Final standings')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Rematch' })).toHaveCount(0)
  })
})

test.describe('the card follows how far you got', () => {
  test.use({ data: { challenges: daily(today, { me: { ...finished('Test Player') } }) } })
  test('on a phone its Share my result and Back to menu buttons are the same width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/c/${dailyCode(today)}`)
    const [share, menu] = await Promise.all(['Share my result', 'Back to menu'].map(
      (name) => page.getByRole('button', { name, exact: true }).boundingBox()))
    expect(menu.y).toBeGreaterThan(share.y + share.height)
    expect(Math.abs(share.width - menu.width)).toBeLessThanOrEqual(1)
    expect(share.width).toBeLessThan(250)
  })

  test('finished: See scores', async ({ page }) => {
    await page.goto('/')
    await expect(card(page).getByRole('button', { name: 'See scores' })).toBeVisible()
    await expect(card(page)).toContainText('1 finished')
  })
})

test('no yesterday\'s results when nobody played yesterday', async ({ page }) => {
  await page.goto('/')
  await expect(card(page)).toBeVisible()
  await expect(card(page).getByRole('button', { name: "Yesterday's results" })).toHaveCount(0)
})

const tomorrow = dayIn(dailyCloses() + 3_600_000)
const ahead = (day, locations) => ({ [dailyCode(day)]: { createdBy: 'luke', opensAt: dailyCloses(Date.parse(`${previousDay(day)}T18:00:00Z`)), locations, ready: true } })

test.describe("tomorrow's places", () => {
  test.use({ data: { challenges: daily(today) } })
  test("opening today's daily finds tomorrow's places in the background, hidden until midnight in Chicago", async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await expect.poll(async () => (await database(page)).data.dailyAhead?.[dailyCode(tomorrow)], { timeout: 15_000 }).toMatchObject({
      createdBy: 'me', opensAt: dailyCloses(), ready: true, locations: expect.any(Array),
    })
    expect((await database(page)).data.dailyAhead[dailyCode(tomorrow)].locations).toHaveLength(5)
  })
})

test.describe("tomorrow's places already saved", () => {
  const SAVED = Array(5).fill({ panoId: 'ahead,1', lat: 5, lng: 6 })
  test.use({ data: { challenges: daily(today), dailyAhead: ahead(tomorrow, SAVED) } })
  test('are left alone', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await page.waitForTimeout(1000)
    const { data, log } = await database(page)
    expect(data.dailyAhead[dailyCode(tomorrow)].locations).toEqual(SAVED)
    expect(log.filter((w) => w.path.startsWith('dailyAhead'))).toEqual([])
  })
})

test.describe("today's places saved yesterday", () => {
  const SAVED = Array(5).fill({ panoId: 'ahead,2', lat: 7, lng: 8 })
  test.use({ data: { dailyAhead: ahead(today, SAVED) } })
  test('become the daily, with no wait to find places', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    const saved = (await database(page)).data.challenges[dailyCode(today)]
    expect(saved).toMatchObject({ daily: today, createdBy: 'me', settings: { ...DAILY_SETTINGS, scoring: 7 } })
    expect(saved.locations).toEqual(SAVED)
  })
})
