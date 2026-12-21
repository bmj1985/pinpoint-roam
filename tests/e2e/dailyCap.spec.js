import { expect, guess, openNewChallenge, startGame, test } from '../support/game.js'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const notice = (page) => page.getByRole('status').filter({ hasText: 'used up' })

const pacificDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now())

test.describe('with the day\'s loads used up', () => {
  test.use({ loads: { maps: 420, viewers: 335, limit: { day: pacificDay, loads: 755, used: 700 } } })

  test('single player says so, and when they come back, instead of starting', async ({ page }) => {
    await page.goto('/single')
    await expect(notice(page)).toContainText("Today's free plays are used up")
    await expect(notice(page)).toContainText("Today's limit is 755 Google map and Street View loads")
    await expect(notice(page)).toContainText(/after \d{1,2}:00/)
    await expect(button(page, 'Start game')).toBeDisabled()
    expect(await page.evaluate(() => window.testMaps?.maps ?? 0)).toBe(0)
  })

  test('a challenge can still be made for later, but not started', async ({ page }) => {
    await page.goto('/')
    await expect(notice(page)).toContainText('You can still start a challenge for later')
    await openNewChallenge(page)
    await expect(button(page, 'Create challenge')).toBeEnabled()
    await page.goto('/c/NEW22')
    await expect(notice(page)).toBeVisible()
    await expect(button(page, 'Start')).toBeDisabled()
  })

  test('a finished challenge\'s leaderboard still opens', async ({ page }) => {
    await page.goto('/c/DNE22')
    await expect(page.getByText('Leaderboard', { exact: true })).toBeVisible()
  })
})

test.describe('with loads used up that only Google counted', () => {
  test.use({ loads: { maps: 95, viewers: 40, limit: { day: pacificDay, loads: 300, used: 300 } } })
  test('the same', async ({ page }) => {
    await page.goto('/single')
    await expect(notice(page)).toBeVisible()
    await expect(button(page, 'Start game')).toBeDisabled()
  })
})

test.describe('with loads carried forward from quieter days', () => {
  test.use({ loads: { maps: 320, viewers: 218, limit: { day: pacificDay, loads: 755, used: 540 } } })
  test('nothing is said past 300, and games start', async ({ page }) => {
    await page.goto('/single')
    await expect(button(page, 'Start game')).toBeEnabled()
    await expect(notice(page)).toHaveCount(0)
  })
})

test('counters that can\'t be read never stop anyone', async ({ page }) => {
  await page.route(/stats\.test\/.*\.json$/, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ status: 401, json: { error: 'Permission denied' } }) : route.fallback())
  await page.goto('/single')
  await expect(button(page, 'Start game')).toBeEnabled()
  await expect(notice(page)).toHaveCount(0)
})

test('someone already playing when the cap is reached carries on: their map is already loaded', async ({ page }) => {
  await page.goto('/single')
  await startGame(page)
  await guess(page)
  await page.route(/stats\.test\/.*\/(maps|viewers)\.json$/, (route) => route.fulfill({ json: 300 }))
  await button(page, 'Next round').click()
  await guess(page)
  await button(page, 'Next round').click()
  await guess(page)
  await button(page, 'See summary').click()
  await button(page, 'Home').click()
  await expect(button(page, 'Start game')).toBeEnabled()
  await expect(notice(page)).toHaveCount(0)
})

// Google's day starts at midnight in California: 08:00 UTC in winter.
for (const [timezoneId, time] of [['America/Denver', '1:00 AM'], ['America/New_York', '3:00 AM'], ['Europe/London', '8:00 AM'], ['Asia/Tokyo', '5:00 PM']]) {
  test.describe(`a player in ${timezoneId}`, () => {
    test.use({ timezoneId, locale: 'en-US', loads: { maps: 200, viewers: 100 } })
    test(`is told ${time}, on their own clock`, async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-21T06:25:00Z'))
      await page.goto('/single')
      await expect(notice(page)).toContainText(`Come back after ${time} your time.`)
    })
  })
}
