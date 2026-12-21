import { expect, guess, openNewChallenge, startGame, test } from '../support/game.js'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const notice = (page) => page.getByRole('status').filter({ hasText: 'used up' })

test.describe('with the day\'s 300 map loads used up', () => {
  test.use({ loads: { maps: 300, viewers: 296 } })

  test('single player says so, and when they come back, instead of starting', async ({ page }) => {
    await page.goto('/single')
    await expect(notice(page)).toContainText("Today's free plays are used up")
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

test.describe('with Street View loads used up', () => {
  test.use({ loads: { maps: 120, viewers: 300 } })
  test('the same', async ({ page }) => {
    await page.goto('/single')
    await expect(notice(page)).toBeVisible()
    await expect(button(page, 'Start game')).toBeDisabled()
  })
})

test.describe('with loads to spare', () => {
  test.use({ loads: { maps: 120, viewers: 118 } })
  test('nothing is said, and games start', async ({ page }) => {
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
