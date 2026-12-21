import { answer, expect, expectFits, newChallenge, openNewChallenge, startGame, tab, test } from '../support/game.js'

const button = (page, name) => page.getByRole('button', { name, exact: true })

for (const [name, viewport] of [['upright', { width: 390, height: 844 }], ['small', { width: 320, height: 568 }], ['on its side', { width: 844, height: 390 }]]) {
  test.describe(`a phone, ${name}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    test('the guess map opens full screen, and keeps its pin when closed', async ({ page }) => {
      await page.goto('/single')
      await expectFits(page)
      await startGame(page, { movement: 'No move' })
      await expectFits(page)
      await page.evaluate((p) => (window.testMaps.pin = p), await answer(page))
      await page.getByRole('button', { name: /🗺\s*Guess/ }).click()
      const map = await page.getByTestId('map').boundingBox()
      expect(map.width).toBeGreaterThan(viewport.width * 0.9)
      expect(map.height).toBeGreaterThan(viewport.height * 0.6)
      await expect(button(page, 'Tap the map to place a pin')).toBeDisabled()
      await page.getByTestId('map').click()
      await button(page, '← Street View').click()
      await expect(page.getByTestId('map')).toBeHidden()
      await page.getByRole('button', { name: /Pinned/ }).click()
      await button(page, 'Guess').click()
      await expect(page.getByText('5,000 points · total 5,000')).toBeVisible()
      await expectFits(page)
      await expect(button(page, 'Next round')).toBeInViewport()
    })

    test('every other screen fits', async ({ page }) => {
      await page.goto('/challenge')
      await expect(newChallenge(page)).toBeVisible()
      await expectFits(page)
      await openNewChallenge(page)
      await expect(page.getByLabel('Name')).toBeInViewport() // the form scrolls into view
      await expectFits(page)
      await page.getByRole('button', { name: 'How scoring works' }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('button', { name: 'Speed counts' }).click()
      const box = await dialog.boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
      expect(await dialog.locator('.overflow-y-auto').evaluateAll((els) => els.every((e) => e.scrollWidth <= e.clientWidth))).toBe(true)
      await button(page, 'Close').click()
      await page.goto('/c/DNE22')
      await expect(button(page, 'Home')).toBeVisible()
      await expectFits(page)
      await button(page, 'Home').click()
      await expect(tab(page, 'Challenge')).toHaveAttribute('aria-selected', 'true')
    })
  })
}
