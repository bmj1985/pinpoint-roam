import { readFileSync } from 'node:fs'
import { expect, guess, startGame, test } from '../support/game.js'

const PLACES = JSON.parse(readFileSync(new URL('../../src/lib/famousPlaces.json', import.meta.url), 'utf8'))
const label = ({ name, city, country }) => [name, ...new Set([city, country].filter(Boolean))].join(', ')

test.beforeEach(async ({ page }) => page.goto('/single'))

for (const movement of ['No move', 'Move around']) {
  test(`${movement}: each round is a different landmark, facing it, and the result names it`, async ({ page }) => {
    await startGame(page, { region: 'Famous places', movement })
    await expect(page.getByText('Every round is a famous landmark.')).toHaveCount(0) // the hint stays on the start screen
    const seen = new Set()
    for (const round of [1, 2, 3]) {
      const view = page.getByTestId('street-view')
      const panoId = await view.getAttribute('data-pano')
      const place = PLACES.find((p) => p.panoId === panoId)
      expect(place).toBeTruthy()
      expect(Number(await view.getAttribute('data-heading'))).toBe(place.heading)
      expect(Number(await view.getAttribute('data-pitch'))).toBe(place.pitch)
      seen.add(place.id)
      await guess(page, { lat: place.lat, lng: place.lng })
      await expect(page.getByText(label(place))).toBeVisible()
      await page.getByRole('button', { name: /Next round|See summary/ }).click()
    }
    expect(seen.size).toBe(3)
  })
}

test('the start screen says what Famous places is', async ({ page }) => {
  await page.locator('label', { hasText: /^\s*Region/ }).locator('select').selectOption('Famous places')
  await expect(page.getByText('Every round is a famous landmark.')).toBeVisible()
})
