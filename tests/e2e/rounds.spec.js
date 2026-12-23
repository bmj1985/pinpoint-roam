import { answer, expect, guess, placePin, startGame, test } from '../support/game.js'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const fast = { minutes: '1', scoring: 'Speed counts' }

test.describe('No move', () => {
  test('stays on the spot, and a perfect game scores full marks', async ({ page }) => {
    await page.goto('/single')
    await startGame(page, { movement: 'No move' })
    await expect(page.getByTitle('Return to start')).toHaveCount(0)
    for (const round of [1, 2, 3]) {
      await guess(page, await answer(page))
      await expect(page.getByText('0 ft away')).toBeVisible()
      await expect(page.getByText(`5,000 points · total ${(round * 5000).toLocaleString()}`)).toBeVisible()
      await page.getByRole('button', { name: /Next round|See summary/ }).click()
    }
    await expect(page.getByText('15,000 / 15,000')).toBeVisible()
    await expect(page.getByText('Best on this device: 15,000')).toBeVisible()
    await expect(page.getByRole('row')).toHaveCount(3) // only distance counts, so a plain list with no headings
  })
  test('the wrong continent costs nothing, and earns no latitude bonus', async ({ page }) => {
    await page.goto('/single')
    await startGame(page, { movement: 'No move' })
    const { lat, lng } = await answer(page)
    // The other side of the world, at the same latitude. Grey countries take
    // no pin (a few in 1,000 games land in one), so move along until one sticks.
    const other = lng > 0 ? lng - 180 : lng + 180
    await placePin(page, { lat, lng: other })
    for (const nudge of [15, -15, 30, -30, 45]) {
      await expect(button(page, 'Guess').or(page.getByRole('status'))).toBeVisible()
      if (await button(page, 'Guess').isVisible()) break
      await page.evaluate((p) => (window.testMaps.pin = p), { lat, lng: other + nudge })
      await page.getByTestId('map').click()
    }
    await button(page, 'Guess').click()
    await expect(page.getByText(/ points · total /)).toBeVisible()
    await expect(page.getByText(/wrong (country|continent)/)).toHaveCount(0)
    await expect(page.getByText(/latitude/)).toHaveCount(0)
  })
})

test('"Start point" goes back to where the round began', async ({ page }) => {
  await page.goto('/single')
  await startGame(page)
  const start = await answer(page)
  await page.getByTestId('street-view').evaluate((el) => (el.dataset.pano = '1,1')) // walked off
  await page.getByTitle('Return to start').click()
  expect(await answer(page)).toEqual(start)
})

test('without speed or a limit there is no clock, and the sum shows only what counted', async ({ page }) => {
  await page.goto('/single')
  await startGame(page)
  await expect(page.getByText('⏱')).toHaveCount(0)
  await expect(page.getByText(/^Max /)).toHaveCount(0)
  await guess(page, await answer(page))
  await expect(page.getByText('Guessed in')).toHaveCount(0)
})

test.describe('the clock', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install()
    await page.goto('/single')
  })
  const max = async (page) => Number((await page.getByText(/^Max /).innerText()).replace(/\D/g, ''))

  test('speed: 10 free seconds, then the most you can score ticks down', async ({ page }) => {
    await startGame(page, fast)
    await expect(page.getByText(/Free look 0:(10|09|08)/)).toBeVisible()
    expect(await max(page)).toBe(5000)
    await page.clock.fastForward(40_000)
    await expect(page.getByText(/⏱ 0:(30|2\d)/)).toBeVisible()
    const left = await max(page)
    expect(left).toBeLessThan(2200) // 30 s into a minute keeps 39%: 1,970
    expect(left).toBeGreaterThan(1700)
  })
  test('the most you can score only moves in steps of 10', async ({ page }) => {
    await startGame(page, fast)
    await page.clock.fastForward(10_000)
    const seen = new Set()
    for (let i = 0; i < 12; i++) {
      seen.add(await max(page))
      await page.clock.runFor(250)
    }
    expect([...seen].every((n) => n % 10 === 0)).toBe(true)
    expect(seen.size).toBeGreaterThan(1) // still falling
  })
  test('the most you can score is redrawn a few times a second, not on every frame', async ({ page }) => {
    await startGame(page, fast)
    await page.clock.fastForward(20_000) // past the free look, so it's falling
    await page.getByText(/^Max /).first().evaluate((el) => {
      window.redraws = 0
      new MutationObserver(() => window.redraws++).observe(el, { characterData: true, childList: true, subtree: true })
    })
    const before = await max(page)
    await page.clock.runFor(2000)
    const redraws = await page.evaluate(() => window.redraws)
    expect(redraws).toBeGreaterThanOrEqual(3) // only when it moves 10 points, on every update this early in the curve
    expect(redraws).toBeLessThanOrEqual(10)
    expect(before - (await max(page))).toBeGreaterThanOrEqual(40) // still keeping up: over 100 points a second
  })
  test('at the buzzer, a pin that is down counts, for a quarter of the points', async ({ page }) => {
    await startGame(page, fast)
    await placePin(page, await answer(page))
    await page.clock.fastForward(71_000)
    await expect(page.getByText('1,250 points · total 1,250')).toBeVisible()
    await expect(page.getByText('× 0.25 speed')).toBeVisible()
    await expect(page.getByText('Guessed in 1:10')).toBeVisible()
  })
  test('at the buzzer without a pin, the round scores 0', async ({ page }) => {
    await startGame(page, { minutes: '5' })
    await page.clock.fastForward(290_000)
    await expect(page.getByText(/⏱ 0:(10|0\d)/)).toHaveClass(/text-urgent/)
    await page.clock.fastForward(12_000)
    await expect(page.getByText('Time ran out')).toBeVisible()
    await expect(page.getByText('0 points · total 0')).toBeVisible()
  })
  test('accuracy only: no free look, and a slow guess keeps its points', async ({ page }) => {
    await startGame(page, { minutes: '1' })
    await expect(page.getByText('Free look')).toHaveCount(0)
    await page.clock.fastForward(50_000)
    await guess(page, await answer(page))
    await expect(page.getByText('5,000 points · total 5,000')).toBeVisible()
  })
})

test('during a game, "How scoring works" explains just that game', async ({ page }) => {
  await page.goto('/single')
  await startGame(page, { region: 'Europe' })
  await guess(page, await answer(page))
  await page.getByRole('button', { name: 'How scoring works' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Speed counts' })).toHaveCount(0)
  await expect(dialog.getByText('= Distance', { exact: true })).toBeVisible()
  await expect(dialog.getByText('500 miles away')).toBeVisible()
  await expect(dialog.getByText(/Penalties|Wrong country|Latitude/)).toHaveCount(0)
})
