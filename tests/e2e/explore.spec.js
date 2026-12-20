import { expect, guess, startGame, test } from '../support/game.js'

// Closing Street View when a screen goes is checked in tests/unit/sharedMaps.test.js.

/**
 * Exploring Street View once the answers are out. The round result, summary
 * and leaderboard maps offer Google's Street View figure: drop it anywhere to
 * look around, and Google's own back arrow returns to the map. While Street
 * View is open the card and buttons step aside; the guess map never offers it.
 */

const button = (page, name) => page.getByRole('button', { name, exact: true })
/** Where the map offers Street View's figure: a top corner, or null for nowhere. */
const figure = (page) => page.evaluate(() => (window.testMap.streetViewControl ? window.testMap.streetViewCorner : null))
/** Opens or closes the map's own Street View, as dropping the figure or pressing Google's back arrow would. */
const exploring = (page, on) => page.evaluate((on) => window.testMap.getStreetView().setVisible(on), on)
/** Nothing of ours sits over the map: no card, switch or exit button. */
async function expectOnlyStreetView(page) {
  await expect(page.locator('section:visible')).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Map type' })).toBeHidden()
  await expect(page.getByTitle(/Exit game|Leave game/)).toBeHidden()
}

test.describe('single player', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/single')
  })

  test('the guess map has no figure; the round result has, and the card comes back after', async ({ page }) => {
    await startGame(page)
    await expect(page.getByTestId('map')).toBeVisible()
    expect(await figure(page)).toBeNull()
    await guess(page)
    await expect(button(page, 'Next round')).toBeVisible()
    expect(await figure(page)).toBe('LEFT_TOP') // the Exit button has the top right
    await exploring(page, true)
    await expectOnlyStreetView(page)
    await exploring(page, false)
    await expect(button(page, 'Next round')).toBeVisible()
    await expect(page.getByTitle('Exit game')).toBeVisible()
    await button(page, 'Next round').click()
    await expect(page.getByText('Round 2 / 3')).toBeVisible()
    await expect(page.getByTestId('map')).toBeVisible()
    expect(await figure(page)).toBeNull()
  })

  test('the summary offers the figure', async ({ page }) => {
    await startGame(page)
    for (let i = 0; i < 3; i++) {
      await guess(page)
      await page.getByRole('button', { name: /Next round|See summary/ }).click()
    }
    await expect(button(page, 'Play again')).toBeVisible()
    expect(await figure(page)).toBe('RIGHT_TOP')
    await exploring(page, true)
    await expectOnlyStreetView(page)
    await exploring(page, false)
    await expect(button(page, 'Play again')).toBeVisible()
  })
})

test('the challenge leaderboard offers the figure', async ({ page }) => {
  await page.goto('/c/DNE22')
  await expect(page.getByRole('tab', { name: 'Final' })).toBeVisible()
  expect(await figure(page)).toBe('RIGHT_TOP')
  await exploring(page, true)
  await expectOnlyStreetView(page)
  await exploring(page, false)
  await expect(page.getByRole('tab', { name: 'Final' })).toBeVisible()
})

// Phones show the leaderboard without a map: see challenges.spec.js.
for (const [name, viewport] of [['a wide screen', { width: 1440, height: 900 }], ['a tablet', { width: 768, height: 1024 }]]) {
  test(`on ${name} the Map / Satellite switch leaves Google's top right corner free for the figure`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/c/DNE22')
    const box = await page.getByRole('group', { name: 'Map type' }).boundingBox()
    expect(viewport.width - (box.x + box.width)).toBeGreaterThanOrEqual(56)
    expect(box.x).toBeGreaterThanOrEqual(0)
  })
}
