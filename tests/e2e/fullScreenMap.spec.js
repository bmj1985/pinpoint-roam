import { answer, expect, startGame, test } from '../support/game.js'

const CHAD = { lat: 15, lng: 19 }
const button = (page, name) => page.getByRole('button', { name, exact: true })

/** How much of the window the guess map's panel covers. */
async function mapCover(page) {
  const box = await page.getByTestId('map').boundingBox()
  const { width, height } = page.viewportSize()
  return { width: box.width / width, height: box.height / height }
}

test.describe('the desktop guess map can go full screen', () => {
  test.use({ viewport: { width: 1600, height: 1000 } })

  test.beforeEach(async ({ page }) => {
    await page.goto('/single')
    await startGame(page, { movement: 'No move' })
  })

  test('from the corner, it fills the window and shrinks back', async ({ page }) => {
    await button(page, '⛶ Full screen').click()
    const cover = await mapCover(page)
    expect(cover.width).toBeGreaterThan(0.95)
    expect(cover.height).toBeGreaterThan(0.85)
    await button(page, 'Exit full screen').click()
    expect((await mapCover(page)).width).toBeLessThan(0.3)
  })

  test('from the enlarged map too, and Esc closes it', async ({ page }) => {
    await page.getByTitle('Click to enlarge the map').click()
    await button(page, '⛶ Full screen').click()
    expect((await mapCover(page)).width).toBeGreaterThan(0.95)
    await page.keyboard.press('Escape')
    await expect(button(page, 'Exit full screen')).toHaveCount(0)
    expect((await mapCover(page)).width).toBeLessThan(0.3)
  })

  test('a pin placed full screen can be guessed', async ({ page }) => {
    await button(page, '⛶ Full screen').click()
    await page.evaluate((p) => (window.testMaps.pin = p), await answer(page))
    await page.getByTestId('map').click()
    await button(page, 'Guess').click()
    await expect(page.getByText('5,000 points · total 5,000')).toBeVisible()
  })

  test('grey countries still show in the legend and still take no pin', async ({ page }) => {
    await button(page, '⛶ Full screen').click()
    await expect(page.getByText('Not in play')).toBeVisible()
    await page.evaluate((p) => (window.testMaps.pin = p), CHAD)
    await page.getByTestId('map').click()
    await expect(page.getByRole('status')).toHaveText("Chad isn't in play this game")
    await expect(button(page, 'Click the map to place a pin')).toBeDisabled()
  })

  test('the next round starts back in the corner', async ({ page }) => {
    await button(page, '⛶ Full screen').click()
    await page.evaluate((p) => (window.testMaps.pin = p), await answer(page))
    await page.getByTestId('map').click()
    await button(page, 'Guess').click()
    await button(page, 'Next round').click()
    await expect(button(page, 'Exit full screen')).toHaveCount(0)
    expect((await mapCover(page)).width).toBeLessThan(0.3)
  })

  test('full screen zooms in so the world spans the window once, and the corner zooms back out', async ({ page }) => {
    await button(page, '⛶ Full screen').click()
    const { width } = await page.getByTestId('map').boundingBox()
    // At zoom z Google draws the world 256 × 2^z pixels wide.
    await expect.poll(() => page.evaluate(() => 256 * 2 ** window.testMaps.zoom)).toBeCloseTo(width, -1)
    await button(page, 'Exit full screen').click()
    expect(await page.evaluate(() => window.testMaps.zoom)).toBe(1)
  })

  test('the enlarged map zooms the same way, and shrinking zooms back out', async ({ page }) => {
    await page.getByTitle('Click to enlarge the map').click()
    // Wait for the map to finish growing.
    await expect.poll(async () => (await page.getByTestId('map').boundingBox()).width).toBeGreaterThan(1000)
    await page.waitForTimeout(400)
    const { width } = await page.getByTestId('map').boundingBox()
    await expect.poll(() => page.evaluate(() => 256 * 2 ** window.testMaps.zoom)).toBeCloseTo(width, -1)
    await button(page, '↘ Shrink').click()
    expect(await page.evaluate(() => window.testMaps.zoom)).toBe(1)
  })

  test('a view you zoomed to stays put when the map shrinks to the corner and grows again', async ({ page }) => {
    await enlargeAndSettle(page)
    await page.evaluate(() => { window.testMap.setZoom(5); window.testMap.setCenter({ lat: 48, lng: 2 }) })
    await button(page, '↘ Shrink').click()
    await page.waitForTimeout(500)
    expect(await view(page)).toEqual({ zoom: 5, center: { lat: 48, lng: 2 } })
    await page.getByTitle('Click to enlarge the map').click()
    await page.waitForTimeout(500)
    expect(await view(page)).toEqual({ zoom: 5, center: { lat: 48, lng: 2 } })
  })

  test('going full screen from the enlarged map keeps where you zoomed, and so does coming back', async ({ page }) => {
    await enlargeAndSettle(page)
    await page.evaluate(() => { window.testMap.setZoom(5); window.testMap.setCenter({ lat: 48, lng: 2 }) })
    await button(page, '⛶ Full screen').click()
    await page.waitForTimeout(500)
    expect(await view(page)).toEqual({ zoom: 5, center: { lat: 48, lng: 2 } })
    await button(page, 'Exit full screen').click()
    await button(page, '⛶ Full screen').click()
    await page.waitForTimeout(500)
    expect(await view(page)).toEqual({ zoom: 5, center: { lat: 48, lng: 2 } })
  })

  test('with a pin down, the corner map centres on it, at the zoom you chose', async ({ page }) => {
    await enlargeAndSettle(page)
    await page.evaluate(() => (window.testMaps.pin = { lat: 48, lng: 2 }))
    await page.getByTestId('map').click()
    await page.evaluate(() => { window.testMap.setZoom(5); window.testMap.setCenter({ lat: 30, lng: 40 }) })
    await button(page, '↘ Shrink').click()
    await page.waitForTimeout(500)
    expect(await view(page)).toEqual({ zoom: 5, center: { lat: 48, lng: 2 } })
  })

  test('with a pin down and no zooming, the corner map centres on it showing the world', async ({ page }) => {
    await button(page, '⛶ Full screen').click()
    await page.evaluate(() => (window.testMaps.pin = { lat: -33, lng: 151 }))
    await page.getByTestId('map').click()
    await button(page, 'Exit full screen').click()
    await page.waitForTimeout(500)
    expect(await view(page)).toEqual({ zoom: 1, center: { lat: -33, lng: 151 } })
  })

  test('growing the map zooms once, straight to its final view, instead of zooming as it grows', async ({ page }) => {
    await page.evaluate(() => (window.testMaps.zooms = 0))
    await page.getByTitle('Click to enlarge the map').click()
    await page.waitForTimeout(600)
    const { width } = await page.getByTestId('map').boundingBox()
    expect(await page.evaluate(() => window.testMaps.zooms)).toBe(1)
    expect(await page.evaluate(() => 256 * 2 ** window.testMaps.zoom)).toBeCloseTo(width, -1)
    await page.evaluate(() => (window.testMaps.zooms = 0))
    await button(page, '⛶ Full screen').click()
    await page.waitForTimeout(600)
    expect(await page.evaluate(() => window.testMaps.zooms)).toBe(1)
    await button(page, 'Exit full screen').click()
    // Google animates setZoom, which can be dizzying; the game jumps instead.
    expect(await page.evaluate(() => window.testMaps.animatedZooms ?? 0)).toBe(0)
  })
})

/** Enlarges the corner map and waits for it to finish growing. */
async function enlargeAndSettle(page) {
  await page.getByTitle('Click to enlarge the map').click()
  await expect.poll(async () => (await page.getByTestId('map').boundingBox()).width).toBeGreaterThan(1000)
  await page.waitForTimeout(500)
}

/** The guess map's zoom and centre. */
const view = (page) => page.evaluate(() => ({ zoom: window.testMap.getZoom(), center: window.testMap.center }))
