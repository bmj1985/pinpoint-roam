import { answer, expect, placePin, startGame, test } from '../support/game.js'

const CHAD = { lat: 15, lng: 19 }
const CHINA = { lat: 35, lng: 105 }
const MID_ATLANTIC = { lat: 30, lng: -40 }
const button = (page, name) => page.getByRole('button', { name, exact: true })
const flashed = (page) => page.evaluate(() => window.testMaps.flashed ?? [])

/** Clicks the open guess map again, at a { lat, lng }. */
async function clickMap(page, pin) {
  await page.evaluate((p) => (window.testMaps.pin = p), pin)
  await page.getByTestId('map').click()
}

test.describe('grey countries are out of play', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/single')
    await startGame(page)
  })

  test('a click on a grey country places no pin, flashes it and says why', async ({ page }) => {
    await placePin(page, CHAD)
    await expect(page.getByRole('status')).toHaveText("Chad isn't in play this game")
    await expect(button(page, 'Click the map to place a pin')).toBeDisabled()
    expect(await flashed(page)).toEqual(['Chad'])
  })

  test('only grey clicks leave Guess disabled', async ({ page }) => {
    await placePin(page, CHAD)
    await clickMap(page, CHINA)
    await expect(page.getByRole('status')).toHaveText("China isn't in play this game")
    await expect(button(page, 'Click the map to place a pin')).toBeDisabled()
  })

  test('a click on a playable country places a pin', async ({ page }) => {
    await placePin(page, await answer(page))
    await expect(button(page, 'Guess')).toBeEnabled()
    await expect(page.getByRole('status')).toHaveCount(0)
  })

  test('a click in open water places a pin', async ({ page }) => {
    await placePin(page, MID_ATLANTIC)
    await expect(button(page, 'Guess')).toBeEnabled()
  })

  test('a grey click does not move a pin already down', async ({ page }) => {
    await placePin(page, await answer(page))
    await clickMap(page, CHAD)
    await expect(page.getByRole('status')).toHaveText("Chad isn't in play this game")
    await button(page, 'Guess').click()
    await expect(page.getByText('0 ft away')).toBeVisible()
  })

  test('the map has a legend for the grey', async ({ page }) => {
    await page.getByTitle('Click to enlarge the map').click()
    await expect(page.getByText('Not in play')).toBeVisible()
  })
})

test('No move uses its own, wider list', async ({ page }) => {
  await page.goto('/single')
  await startGame(page, { movement: 'No move' })
  await placePin(page, CHINA)
  await expect(button(page, 'Guess')).toBeEnabled()
  await clickMap(page, CHAD)
  await expect(page.getByRole('status')).toHaveText("Chad isn't in play this game")
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('the full-screen map shows the legend, and blocks grey taps', async ({ page }) => {
    await page.goto('/single')
    await startGame(page)
    await page.getByRole('button', { name: /🗺\s*Guess/ }).click()
    await expect(page.getByText('Not in play')).toBeInViewport()
    await clickMap(page, CHAD)
    await expect(page.getByRole('status')).toHaveText("Chad isn't in play this game")
    await expect(button(page, 'Tap the map to place a pin')).toBeDisabled()
  })
})

test('challenges block grey clicks too', async ({ page }) => {
  await page.goto('/challenge')
  await button(page, 'Play: New one').click()
  await button(page, 'Start').click()
  await expect(page.getByText('Round 1 / 1')).toBeVisible()
  await placePin(page, CHAD)
  await expect(page.getByRole('status')).toHaveText("Chad isn't in play this game")
  await expect(button(page, 'Click the map to place a pin')).toBeDisabled()
  await clickMap(page, await answer(page))
  await expect(button(page, 'Guess')).toBeEnabled()
})
