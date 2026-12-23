import { answer, clock, expect, field, guess, lookupsSettled, minutesBox, newChallenge, noLimit, setMinutes, startGame, tab, test } from '../support/game.js'

const options = (select) => select.locator('option').allInnerTexts()

test.beforeEach(async ({ page }) => {
  await page.goto('/single')
})

test('every setting and its choices', async ({ page }) => {
  expect(await options(field(page, 'Region'))).toEqual(['World', 'United States', 'Europe', 'Asia', 'Africa', 'Famous places'])
  expect(await options(field(page, 'Movement'))).toEqual(['Move around', 'No move'])
  expect(await options(field(page, 'Rounds'))).toEqual(['3', '5', '10'])
  await expect(noLimit(page)).not.toBeChecked()
  await expect(minutesBox(page)).toHaveValue('5')
  const quick = page.getByRole('group', { name: 'Quick picks' }).getByRole('button')
  await expect(quick).toHaveText(['1 min', '2 min', '5 min', '10 min', '30 min', '60 min'])
})

test('Scoring only shows with a time limit', async ({ page }) => {
  await noLimit(page).check()
  await expect(field(page, 'Scoring')).toHaveCount(0)
  await setMinutes(page, 5)
  expect(await options(field(page, 'Scoring'))).toEqual(['Accuracy only', 'Speed counts'])
  await field(page, 'Scoring').selectOption('Speed counts')
  await expect(page.getByText('After a 10-second free look')).toBeVisible()
  await noLimit(page).check()
  await expect(field(page, 'Scoring')).toHaveCount(0)
  await expect(page.getByText('After a 10-second free look')).toHaveCount(0)
})

test('No move starts with 2 minutes, and going back restores the earlier limit', async ({ page }) => {
  await setMinutes(page, 5)
  await field(page, 'Movement').selectOption('No move')
  await expect(minutesBox(page)).toHaveValue('2')
  await expect(page.getByText('Look all around from one spot.')).toBeVisible()
  await expect(page.getByText(/latitude|wrong country/)).toHaveCount(0)
  await field(page, 'Movement').selectOption('Move around')
  await expect(minutesBox(page)).toHaveValue('5')
})

test('the minutes box keeps to 1 to 180, and says when it changes what was typed', async ({ page }) => {
  const start = page.getByRole('button', { name: 'Start game' })
  await noLimit(page).uncheck()
  for (const [typed, kept, note] of [['500', '180', 'Changed to 180 minutes, the longest allowed.'], ['0', '1', 'Changed to 1 minute, the shortest allowed.'], ['2.5', '3', 'Changed to 3 minutes: whole minutes only.']]) {
    await minutesBox(page).fill(typed)
    await minutesBox(page).blur()
    await expect(minutesBox(page)).toHaveValue(kept)
    await expect(page.getByText(note)).toBeVisible()
    await expect(start).toBeEnabled()
  }
  await minutesBox(page).fill('45')
  await minutesBox(page).blur()
  await expect(page.getByText(/^Changed to/)).toBeHidden()
})

test('quick picks fill the box, and the total follows the rounds', async ({ page }) => {
  await noLimit(page).uncheck()
  await page.getByRole('button', { name: '30 min', exact: true }).click()
  await expect(minutesBox(page)).toHaveValue('30')
  await expect(page.getByText('5 rounds × 30 min = up to 2 h 30 min')).toBeVisible()
  await field(page, 'Rounds').selectOption('3')
  await expect(page.getByText('3 rounds × 30 min = up to 1 h 30 min')).toBeVisible()
  await minutesBox(page).fill('7')
  await expect(page.getByText('3 rounds × 7 min = up to 21 min')).toBeVisible()
})

test('a 90 minute round counts down from 1:30:00', async ({ page }) => {
  await startGame(page, { minutes: '90' })
  await expect(page.getByText(/⏱\s*1:(30:00|29:5\d)/)).toBeVisible()
  expect(await clock(page)).toBeGreaterThan(5380)
})

test.describe('"How scoring works"', () => {
  const dialog = (page) => page.getByRole('dialog', { name: 'How scoring works' })
  const open = (page) => page.getByRole('button', { name: 'How scoring works' }).click()

  test('it credits the border data, with its licence', async ({ page }) => {
    await open(page)
    for (const choice of ['Accuracy only', 'Speed counts']) {
      await dialog(page).getByRole('button', { name: choice }).click()
      await expect(dialog(page).getByText('Borders: geoBoundaries (CC BY 4.0), simplified.').filter({ visible: true })).toHaveCount(1)
      for (const [name, href] of [['geoBoundaries', 'https://www.geoboundaries.org/'], ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/']]) {
        await expect(dialog(page).getByRole('link', { name })).toHaveAttribute('href', href)
        await expect(dialog(page).getByRole('link', { name })).toHaveAttribute('target', '_blank') // a game stays open
      }
    }
  })

  test('its tabs compare the two ways of scoring', async ({ page }) => {
    await open(page)
    await expect(dialog(page).getByRole('button', { name: 'Accuracy only' })).toHaveAttribute('aria-pressed', 'true')
    await expect(dialog(page).getByText("How fast you guess doesn't affect your points, but the time limit does.")).toBeVisible()
    // Anything within about 650 feet (200 m) rounds to 5,000, so that's what the table says.
    await expect(dialog(page).getByRole('row', { name: 'Spot on (within about 650 feet) 5,000' })).toBeVisible()
    // Miles all through, with the points worked out from the same distance in km (500 miles is 804.7 km).
    await expect(dialog(page).getByRole('row', { name: '500 miles away 3,344' })).toBeVisible()
    await expect(dialog(page).getByText('−miles ÷ Scale').filter({ visible: true })).toBeVisible()
    await expect(dialog(page).getByText('= 1,243 × √(5 ÷ minutes)').filter({ visible: true })).toBeVisible()
    await expect(dialog(page).getByText('every extra 1,000 miles leaves about 45%').filter({ visible: true })).toBeVisible()
    await expect(dialog(page)).not.toContainText(/\bkm\b|\d m\b/)
    await expect(dialog(page).getByText('= Distance', { exact: true })).toBeVisible()
    await dialog(page).getByRole('button', { name: 'Speed counts' }).click()
    await expect(dialog(page).getByText("How fast you guess doesn't affect")).toBeHidden()
    await expect(dialog(page).getByText('= round(Distance × Speed)', { exact: true })).toBeVisible()
    // 10 s free + 60 s used, with 1, 2, 3 and 5 minutes.
    await expect(dialog(page).getByText('it drops evenly to 70% when time runs out')).toBeVisible()
    await expect(dialog(page).getByRole('row', { name: /^1:10 / })).toHaveText(/1:10\s*0\.70\s*0\.85\s*0\.90\s*0\.94/)
    await expect(dialog(page).getByRole('row', { name: /^5:10 / })).toHaveText(/5:10\s*–\s*–\s*–\s*0\.70/)
  })
  test('a chart and the points go by the time limit in a single player game, but not yet in a challenge', async ({ page }) => {
    const chart = page.getByRole('img', { name: /^Chart of points by distance/ }).filter({ visible: true })
    await minutesBox(page).fill('1')
    await open(page)
    await expect(chart).toHaveAccessibleName(/1,000 miles away, 1 min: 3,489 points, 5 min: 2,236 points, 30 min: 697 points\./)
    await expect(chart.locator('svg').getByText('30 min')).toBeVisible()
    await expect(dialog(page).getByRole('row', { name: '500 miles away 4,177' })).toBeVisible()
    await expect(dialog(page).getByText('Scale is 2,779 for 1-minute rounds').filter({ visible: true })).toBeVisible()
    await chart.hover()
    await expect(chart.getByText(/miles away/)).toBeVisible()
    await page.keyboard.press('Escape')
    await field(page, 'Region').selectOption('United States')
    await open(page)
    await expect(chart).toHaveAccessibleName(/1,000 miles away, 2,236 points\./)
    await page.keyboard.press('Escape')
    await tab(page, 'Challenge').click()
    await open(page)
    await expect(chart).toHaveAccessibleName(/1,000 miles away, 2,236 points\./)
    await expect(dialog(page).getByText("Time doesn't affect your points.")).toBeVisible()
  })
  test("without the chart, when it can't be fetched, the points are still there", async ({ page }) => {
    await page.route(/ScoringChart/, (route) => route.abort())
    await open(page)
    await expect(dialog(page).getByText("The chart couldn't be loaded").filter({ visible: true })).toBeVisible()
    await expect(dialog(page).getByRole('row', { name: '500 miles away 3,344' })).toBeVisible()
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
    await expect(dialog(page).getByText('A tie goes to whoever was closer in all').locator('visible=true')).toBeVisible()
  })
})

test('an address the game doesn\'t know shows the Challenge tab', async ({ page }) => {
  await page.goto('/nothing/here')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('tab', { name: 'Challenge' })).toHaveAttribute('aria-selected', 'true')
})

test("says so when no place can be found", async ({ page }) => {
  await page.addInitScript(() => (window.testMaps = { noPhotos: true }))
  await page.goto('/single')
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByText('Could not find a Street View location. Please try again.')).toBeVisible()
  await expect(page).toHaveURL('/single')
})

test.describe('a place is looked for before it is needed', () => {
  const lookups = (page) => page.evaluate(() => window.testMaps?.lookups ?? 0)
  const noMorePhotos = (page) => page.evaluate(() => (window.testMaps.noPhotos = true))
  const waiting = (page) => page.getByText('Finding a place to drop you…')

  test('while the start screen is showing, so Start begins the game at once', async ({ page }) => {
    await expect.poll(() => lookups(page)).toBeGreaterThan(0)
    await noMorePhotos(page) // nothing more can be found: the game has to have its place already
    await page.getByRole('button', { name: 'Start game' }).click()
    await expect(page.getByText('Round 1 / 5')).toBeVisible()
    await expect(waiting(page)).toHaveCount(0)
  })

  test('again when the Region or Movement changes', async ({ page }) => {
    await expect.poll(() => lookups(page)).toBeGreaterThan(0)
    await field(page, 'Region').selectOption('Africa')
    await field(page, 'Movement').selectOption('No move')
    await page.waitForTimeout(300)
    await noMorePhotos(page)
    await page.getByRole('button', { name: 'Start game' }).click()
    await expect(page.getByText('Round 1 / 5')).toBeVisible()
    const { lat, lng } = await answer(page)
    expect(lat > -36 && lat < 38 && lng > -26 && lng < 60).toBe(true) // inside Africa's box
  })

  test('not on the Challenge tab, which finds its own places', async ({ page }) => {
    await page.goto('/challenge')
    await expect(newChallenge(page)).toBeVisible()
    await page.waitForTimeout(300)
    expect(await lookups(page)).toBe(0)
  })

  test('during each round for the next, and at the summary for "Play again"', async ({ page }) => {
    await startGame(page, { rounds: '3' })
    for (const next of ['Next round', 'Next round', 'See summary']) {
      await guess(page)
      await lookupsSettled(page)
      if (next !== 'See summary') await noMorePhotos(page)
      await page.getByRole('button', { name: next, exact: true }).click()
      await page.evaluate(() => (window.testMaps.noPhotos = false))
    }
    await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible()
    await lookupsSettled(page)
    await noMorePhotos(page)
    await page.getByRole('button', { name: 'Play again' }).click()
    await expect(page.getByText('Round 1 / 3')).toBeVisible()
  })
})
