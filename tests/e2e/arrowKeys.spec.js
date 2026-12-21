import { expect, startGame, test } from '../support/game.js'

test.use({ viewport: { width: 1600, height: 1000 } })

const spot = (page) => page.getByTestId('street-view').getAttribute('data-pano')
/** How far north the arrow keys have gone, from the round's start. */
const north = async (page, start) => Number((await spot(page)).split(',')[0]) - Number(start.split(',')[0])

test.beforeEach(async ({ page }) => {
  await page.goto('/single')
  await startGame(page)
})

test('the arrow keys walk after pressing a game button, and quick taps all count', async ({ page }) => {
  await page.getByTitle('Level the view and reset zoom').click()
  const start = await spot(page)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
  await expect.poll(async () => Math.abs(await north(page, start))).toBeCloseTo(4)
})

test('after enlarging and shrinking the guess map too, but not while it hides the view', async ({ page }) => {
  await page.getByRole('button', { name: '↖ Enlarge' }).click()
  await page.getByRole('button', { name: '↘ Shrink' }).click()
  const start = await spot(page)
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => Math.abs(await north(page, start))).toBeCloseTo(1)
  const there = await spot(page)
  await page.getByRole('button', { name: '⛶ Full screen' }).click()
  await page.keyboard.press('ArrowUp')
  await page.getByRole('button', { name: 'Exit full screen' }).click()
  expect(await spot(page)).toBe(there)
})
