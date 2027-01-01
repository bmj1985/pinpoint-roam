import { expect, expectFits, field, openNewChallenge, path, database, test } from '../support/game.js'

const ROUNDS = 40
const at = (i) => ({ lat: ((i * 7) % 120) - 60, lng: ((i * 37) % 340) - 170 })
const player = (name, score) => ({
  name, startedAt: 1, finishedAt: 2, total: score * ROUNDS, played: ROUNDS,
  rounds: Array.from({ length: ROUNDS }, (_, i) => ({ ...at(i + 1), distanceKm: 900, score })),
})
const settings = { rounds: ROUNDS, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 5 }
const LNG22 = {
  name: 'Long one', closesAt: Date.now() + 3_600_000, settings,
  locations: Array.from({ length: ROUNDS }, (_, i) => ({ panoId: `${at(i).lat},${at(i).lng}`, ...at(i) })),
  results: { me: player('Test Player', 3000), luke: player('Luke', 4000) },
}

test.describe('a leaderboard of 40 rounds', () => {
  test.use({ data: { challenges: { LNG22 } } })
  for (const [name, viewport] of [['laptop', { width: 1280, height: 720 }], ['phone', { width: 390, height: 844 }]])
    test(`picks a round from a menu, and its buttons stay in reach, on a ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/c/LNG22')
      const menu = page.getByRole('combobox', { name: 'Leaderboard for' })
      await expect(menu.locator('option')).toHaveCount(ROUNDS + 1)
      await menu.selectOption('Round 38')
      await expect(page.getByText('Final place in brackets.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Home', exact: true })).toBeInViewport()
      await page.getByText('How your score adds up').click()
      await expect(page.getByText(/^559/).last()).toBeVisible()
      expect((await page.getByRole('table').last().locator('..').boundingBox()).height).toBeLessThan(300) // it scrolls
      await expectFits(page)
    })
})

test('a single player game longer than 10 rounds plays on, and its summary keeps the buttons in reach', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/single')
  await field(page, 'Region').selectOption('Famous places')
  await field(page, 'Rounds').fill('12')
  await page.getByLabel('No limit').check()
  await page.getByRole('button', { name: 'Start game' }).click()
  for (let i = 1; i <= 12; i++) {
    await expect(page.getByText(`Round ${i} / 12`)).toBeVisible()
    await page.getByRole('button', { name: /Guess/ }).first().click()
    await page.getByTestId('map').click()
    await page.getByRole('button', { name: 'Guess', exact: true }).last().click()
    await page.getByRole('button', { name: i < 12 ? 'Next round' : /summary|results/i }).click()
  }
  await expect(page.getByRole('button', { name: 'Play again' })).toBeInViewport()
  await expectFits(page)
})

test('a challenge can have any number of rounds', async ({ page }) => {
  await page.goto('/challenge')
  await openNewChallenge(page)
  await page.getByLabel('Rounds').fill('12')
  await page.getByRole('button', { name: 'Create challenge' }).click()
  await expect(page.getByText('Challenge ready!')).toBeVisible()
  const saved = (await database(page)).data.challenges[path(page).split('/')[2]]
  expect(saved.settings.rounds).toBe(12)
  expect(saved.locations).toHaveLength(12)
})
