import { expect, field, tab, test } from '../support/game.js'

const options = (select) => select.locator('option').allInnerTexts()

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('every setting and its choices', async ({ page }) => {
  expect(await options(field(page, 'Region'))).toEqual(['World', 'United States', 'Europe', 'Asia', 'Africa'])
  expect(await options(field(page, 'Movement'))).toEqual(['Move around', 'No move'])
  expect(await options(field(page, 'Rounds'))).toEqual(['3', '5', '10'])
  expect(await options(field(page, 'Time per round'))).toEqual(['No limit', '1 minute', '2 minutes', '3 minutes', '5 minutes', '30 minutes', '60 minutes'])
})

test('Scoring only shows with a time limit', async ({ page }) => {
  await expect(field(page, 'Scoring')).toHaveCount(0)
  await field(page, 'Time per round').selectOption('5 minutes')
  expect(await options(field(page, 'Scoring'))).toEqual(['Accuracy only', 'Speed counts'])
  await field(page, 'Scoring').selectOption('Speed counts')
  await expect(page.getByText('After a 10-second free look')).toBeVisible()
  await field(page, 'Time per round').selectOption('No limit')
  await expect(field(page, 'Scoring')).toHaveCount(0)
  await expect(page.getByText('After a 10-second free look')).toHaveCount(0)
})

test('No move starts with 2 minutes, and going back restores the earlier limit', async ({ page }) => {
  await field(page, 'Time per round').selectOption('5 minutes')
  await field(page, 'Movement').selectOption('No move')
  await expect(field(page, 'Time per round')).toHaveValue('120')
  await expect(page.getByText('Look all around from one spot.')).toBeVisible()
  await expect(page.getByText(/latitude|wrong country/)).toHaveCount(0)
  await field(page, 'Movement').selectOption('Move around')
  await expect(field(page, 'Time per round')).toHaveValue('300')
})

test.describe('"How scoring works"', () => {
  const dialog = (page) => page.getByRole('dialog', { name: 'How scoring works' })
  const open = (page) => page.getByRole('button', { name: 'How scoring works' }).click()

  test('its tabs compare the two ways of scoring', async ({ page }) => {
    await open(page)
    await expect(dialog(page).getByRole('button', { name: 'Accuracy only' })).toHaveAttribute('aria-pressed', 'true')
    await expect(dialog(page).getByText("Time doesn't affect your points.")).toBeVisible()
    await expect(dialog(page).getByText('= Distance', { exact: true })).toBeVisible()
    await dialog(page).getByRole('button', { name: 'Speed counts' }).click()
    await expect(dialog(page).getByText("Time doesn't affect your points.")).toBeHidden()
    await expect(dialog(page).getByText('= round(Distance × Speed)', { exact: true })).toBeVisible()
    // 10 s free + 60 s used, with 1, 2, 3 and 5 minutes.
    await expect(dialog(page).getByRole('row', { name: /^1:10 / })).toHaveText(/1:10\s*0\.50\s*0\.75\s*0\.83\s*0\.90/)
    await expect(dialog(page).getByRole('row', { name: /^5:10 / })).toHaveText(/5:10\s*–\s*–\s*–\s*0\.50\s*0\.92\s*0\.96/)
    // and with 30 and 60 minutes
    await expect(dialog(page).getByRole('row', { name: /^30:10 / })).toHaveText(/30:10\s*–\s*–\s*–\s*–\s*0\.50\s*0\.75/)
    await expect(dialog(page).getByRole('row', { name: /^60:10 / })).toHaveText(/60:10\s*–\s*–\s*–\s*–\s*–\s*0\.50/)
  })
  test('closes with the ✕, the Escape key, or a click outside it', async ({ page }) => {
    for (const close of [
      () => dialog(page).getByRole('button', { name: 'Close' }).click(),
      () => page.keyboard.press('Escape'),
      () => page.mouse.click(5, 5),
    ]) {
      await open(page)
      await expect(dialog(page)).toBeVisible()
      await close()
      await expect(dialog(page)).toBeHidden()
    }
  })
  test('follows the settings, and adds a note on the Challenge tab', async ({ page }) => {
    await field(page, 'Region').selectOption('United States')
    await open(page)
    await expect(dialog(page).getByText(/Penalties|Wrong state|Wrong continent|Latitude/)).toHaveCount(0)
    await page.keyboard.press('Escape')
    await tab(page, 'Challenge').click()
    await open(page)
    await expect(dialog(page).getByText('the leaderboard stays hidden until you finish').locator('visible=true')).toBeVisible()
  })
})

test('an address the game doesn\'t know shows the start screen', async ({ page }) => {
  await page.goto('/nothing/here')
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible()
})

test("says so when no place can be found", async ({ page }) => {
  await page.evaluate(() => (window.testMaps.noPhotos = true))
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByText('Could not find a Street View location. Please try again.')).toBeVisible()
  await expect(page).toHaveURL('/')
})
