import { database, expect, field, minutesBox, path, test } from '../support/game.js'

const HOUR = 3_600_000
const round = { lat: 41, lng: -84, distanceKm: 140, score: 4000 }
const PLACE = { panoId: '40,-83', lat: 40, lng: -83 }

test.use({
  data: {
    challenges: {
      REM22: {
        name: 'Saturday fun', createdAt: Date.now() - 2 * HOUR, closesAt: Date.now() + HOUR,
        settings: { rounds: 3, region: 'europe', movement: 'none', timeLimit: 600, speed: true, scoring: 6 },
        locations: [PLACE, PLACE, PLACE],
        results: { me: { name: 'Test Player', startedAt: 1, finishedAt: 2, total: 12000, rounds: [round, round, round] } },
      },
    },
  },
})

const rematch = (page) => page.getByRole('button', { name: 'Rematch' })

test('Rematch opens the new challenge form filled in like this one, and Create makes it with new places', async ({ page }) => {
  await page.goto('/c/REM22')
  await rematch(page).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('status').filter({ hasText: 'Rematch' })).toContainText('Same settings as Saturday fun, with new places')
  await expect(page.getByLabel('Name')).toHaveValue('Saturday fun')
  await expect(field(page, 'Region')).toHaveValue('europe')
  await expect(field(page, 'Movement')).toHaveValue('none')
  await expect(field(page, 'Rounds')).toHaveValue('3')
  await expect(minutesBox(page)).toHaveValue('10')
  await expect(page.getByLabel('Open for')).toHaveValue('3')
  await expect(field(page, 'Scoring').locator('option:checked')).toHaveText(/Speed counts/)
  await page.getByRole('button', { name: 'Create challenge' }).click()
  await expect(page.getByText('Challenge ready!')).toBeVisible()
  const code = path(page).split('/')[2]
  expect(code).not.toBe('REM22')
  const saved = (await database(page)).data.challenges[code]
  expect(saved).toMatchObject({
    name: 'Saturday fun', createdBy: 'me',
    settings: { rounds: 3, region: 'europe', movement: 'none', timeLimit: 600, speed: true, scoring: 7 },
  })
  expect(saved.locations).toHaveLength(3)
})

test('the rematch settings are only filled in once: the menu after it starts fresh', async ({ page }) => {
  await page.goto('/c/REM22')
  await rematch(page).click()
  await expect(page.getByLabel('Name')).toHaveValue('Saturday fun')
  await page.reload()
  await expect(page.getByLabel('Name')).toHaveValue('')
  await expect(page.getByRole('status').filter({ hasText: 'Rematch' })).toHaveCount(0)
})

test('a closed challenge you didn\'t play can be rematched too', async ({ page }) => {
  await page.goto('/c/SHT22')
  await rematch(page).click()
  await expect(page.getByLabel('Name')).toHaveValue('Closed one')
})

test('on a small phone the leaderboard\'s buttons fit side by side or wrap, never off the screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/c/REM22')
  for (const name of ['Share my result', 'Rematch', 'Back to menu']) {
    const box = await page.getByRole('button', { name }).boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
  }
})
