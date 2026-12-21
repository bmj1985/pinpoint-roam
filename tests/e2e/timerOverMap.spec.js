import { expect, startGame, test } from '../support/game.js'

const HOUR = 3_600_000
const button = (page, name) => page.getByRole('button', { name, exact: true })

/**
 * A round clock the player can actually see: some ⏱ (or free look) on screen whose middle
 * isn't covered by anything else, such as the guess map.
 */
async function expectClockOnTop(page, text = /⏱|Free look/) {
  await expect
    .poll(() =>
      page.getByText(text).evaluateAll((els) =>
        els.some((el) => {
          const r = el.getBoundingClientRect()
          if (!r.width || !r.height) return false
          const x = r.left + r.width / 2
          const y = r.top + r.height / 2
          if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false
          return el.contains(document.elementFromPoint(x, y))
        }),
      ),
    )
    .toBe(true)
}

test.describe('desktop: the clock stays in view over the guess map', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test.beforeEach(async ({ page }) => {
    await page.goto('/single')
    await startGame(page, { movement: 'No move', minutes: '5' })
    await expectClockOnTop(page)
  })

  test('with the map enlarged', async ({ page }) => {
    await page.getByTitle('Click to enlarge the map').click()
    await expectClockOnTop(page)
  })

  test('with the map full screen, and once back in the corner', async ({ page }) => {
    await button(page, '⛶ Full screen').click()
    await expectClockOnTop(page)
    await button(page, 'Exit full screen').click()
    await expectClockOnTop(page)
  })
})

test('desktop: no time limit, no clock on the full screen map', async ({ page }) => {
  await page.goto('/single')
  await startGame(page, { movement: 'No move' })
  await button(page, '⛶ Full screen').click()
  await expect(page.getByText(/⏱/)).toHaveCount(0)
})

for (const [name, viewport] of [['upright', { width: 390, height: 844 }], ['small', { width: 320, height: 568 }], ['on its side', { width: 844, height: 390 }]]) {
  test.describe(`a phone, ${name}: the clock stays in view on the map sheet`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    test('single player', async ({ page }) => {
      await page.goto('/single')
      await startGame(page, { movement: 'No move', minutes: '5' })
      await page.getByRole('button', { name: /🗺\s*Guess/ }).click()
      await expectClockOnTop(page)
      // It doesn't sit on the "Not in play" key.
      const clock = await page.getByTestId('map-clock').boundingBox()
      const key = await page.getByText('Not in play').boundingBox()
      expect(clock.x >= key.x + key.width || clock.y >= key.y + key.height).toBe(true)
      await button(page, '← Street View').click()
      await expectClockOnTop(page)
    })
  })
}

test.describe('a phone, challenge: the clock stays in view on the map sheet', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    data: { challenges: { TIME2: {
      name: 'Clock', createdBy: 'me', closesAt: Date.now() + HOUR,
      settings: { rounds: 1, region: 'world', movement: 'none', timeLimit: 300, speed: true, scoring: 6 },
      locations: [{ panoId: '48,2', lat: 48, lng: 2 }],
    } } },
  })

  test('with speed counting, the points left come too', async ({ page }) => {
    await page.goto('/challenge')
    await button(page, 'Play: Clock').click()
    await button(page, 'Start').click()
    await page.getByRole('button', { name: /🗺\s*Guess/ }).click()
    await expectClockOnTop(page)
    await expect(page.getByTestId('map-clock')).toContainText(/\d/)
    await expect(page.getByTestId('map-clock')).toContainText(PointsLeftText)
  })
})

/** What PointsLeft shows: a number of points. */
const PointsLeftText = /Max \d/
