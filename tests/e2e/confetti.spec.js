import { answer, expect, guess, test } from '../support/game.js'

// Confetti on the leaderboard for whoever finishes with the top score, unless they're the first to finish.
const HOUR = 3_600_000
const settings = { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 8 }
const locations = [{ panoId: '40,-83', lat: 40, lng: -83 }]
const luke = { name: 'Luke S', startedAt: 1, finishedAt: 2, total: 3000, rounds: [{ lat: 45, lng: -90, distanceKm: 800, score: 3000 }] }
const game = (results) => ({ createdBy: 'luke', closesAt: Date.now() + HOUR, settings, locations, results })
test.use({ data: { challenges: { BEAT2: game({ luke }), SOLO2: game({ mia: { name: 'Mia', startedAt: 3, total: 0 } }) } } })

const confetti = (page) => page.getByTestId('confetti')
const news = (page) => page.getByText('🎉 You took the top score!')
/** Plays the one round, with the pin on the answer or far from it, through to the leaderboard. */
async function finish(page, code, { far = false } = {}) {
  await page.goto(`/c/${code}`)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  const spot = await answer(page)
  await guess(page, far ? { lat: -spot.lat, lng: spot.lng + 150 } : spot)
  await page.getByRole('button', { name: 'See the leaderboard' }).click()
  await expect(page.getByText('Leaderboard', { exact: true })).toBeVisible()
}

test('beating everyone who has finished brings confetti, once, and says so', async ({ page }) => {
  await finish(page, 'BEAT2')
  await expect(page.getByRole('row', { name: /Test P/ })).toContainText('5,000')
  await expect(news(page)).toBeVisible()
  await expect(confetti(page)).toBeVisible()
  // It can't be clicked, so the board under it works straight away.
  expect(await confetti(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')
  await expect(confetti(page)).toHaveCount(0, { timeout: 10_000 }) // it ends by itself
  await page.reload()
  await expect(page.getByText('Leaderboard', { exact: true })).toBeVisible()
  await expect(confetti(page)).toHaveCount(0)
  await expect(news(page)).toHaveCount(0)
})

test('a score that is not the best brings none', async ({ page }) => {
  await finish(page, 'BEAT2', { far: true })
  await expect(page.getByRole('row', { name: /Luke S/ })).toContainText('3,000')
  await expect(confetti(page)).toHaveCount(0)
  await expect(news(page)).toHaveCount(0)
})

test('the first to finish gets none, whatever the score', async ({ page }) => {
  await finish(page, 'SOLO2')
  await expect(page.getByRole('row', { name: /Test P/ })).toContainText('5,000')
  await expect(confetti(page)).toHaveCount(0)
  await expect(news(page)).toHaveCount(0)
})

test.describe('on a device that asks for less motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('the news is in words only', async ({ page }) => {
    await finish(page, 'BEAT2')
    await expect(news(page)).toBeVisible()
    await expect(confetti(page)).toHaveCount(0)
  })
})
