import { expect, expectFits, guess, startGame, test } from '../support/game.js'

/**
 * The Map / Satellite switch on the end-of-game maps: the single player
 * summary and the challenge leaderboard. Satellite is Google's "hybrid"
 * (photos with place names and borders). It changes in one step, with no
 * zoom or pan, and every other map in the game stays a plain map.
 */

const button = (page, name) => page.getByRole('button', { name, exact: true })
const mapType = (page) => page.evaluate(() => window.testMap.getMapTypeId())
const animated = (page) => page.evaluate(() => window.testMaps.animated ?? [])

/** The switch's button is on top where it sits, not hidden under the card. */
async function expectOnTop(page, name) {
  await expect
    .poll(() =>
      button(page, name).evaluate((el) => {
        const r = el.getBoundingClientRect()
        const x = r.left + r.width / 2
        const y = r.top + r.height / 2
        return x > 0 && y > 0 && x < innerWidth && y < innerHeight && el.contains(document.elementFromPoint(x, y))
      }),
    )
    .toBe(true)
}

/**
 * Where the switch sits: its centre across, and its gap above the card's top
 * (or the window's bottom when no card is below it).
 */
const spot = (page) => page.evaluate(() => {
  const sw = document.querySelector('[aria-label="Map type"]').getBoundingClientRect()
  const card = document.querySelector('section')?.getBoundingClientRect()
  const below = card && card.left < sw.right && card.right > sw.left && card.top >= sw.bottom ? card.top : innerHeight
  return { x: Math.round(sw.left + sw.width / 2), card: card && { left: card.left, right: card.right }, gap: Math.round(below - sw.bottom) }
})

async function finishGame(page) {
  await startGame(page, { rounds: '3' })
  for (let i = 0; i < 3; i++) {
    await guess(page)
    await page.getByRole('button', { name: /Next round|See summary/ }).click()
  }
  await expect(button(page, 'Play again')).toBeVisible()
}

test.describe('single player summary', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/single')
    await finishGame(page)
  })

  test('opens on Map, and Satellite switches in one step with no zoom or pan', async ({ page }) => {
    await expect(button(page, 'Map')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Satellite')).toHaveAttribute('aria-pressed', 'false')
    expect(await mapType(page)).toBe('roadmap')
    await page.evaluate(() => (window.testMaps.animated = []))
    await button(page, 'Satellite').click()
    await expect(button(page, 'Satellite')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Map')).toHaveAttribute('aria-pressed', 'false')
    expect(await mapType(page)).toBe('hybrid')
    await button(page, 'Map').click()
    expect(await mapType(page)).toBe('roadmap')
    expect(await animated(page)).toEqual([])
  })

  test('the next game guesses on a plain map again', async ({ page }) => {
    await button(page, 'Satellite').click()
    await button(page, 'Play again').click()
    await expect(page.getByTestId('street-view')).toBeVisible()
    await page.getByTitle('Click to enlarge the map').click()
    expect(await mapType(page)).toBe('roadmap')
    await expect(button(page, 'Satellite')).toHaveCount(0)
  })

  test('on a wide screen it sits at the top right, left of the Street View figure', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await expectOnTop(page, 'Satellite')
    const box = await page.getByRole('group', { name: 'Map type' }).boundingBox()
    expect(box.y).toBeLessThan(30)
    expect(1440 - (box.x + box.width)).toBeGreaterThanOrEqual(56)
    expect(1440 - (box.x + box.width)).toBeLessThan(80)
  })

  for (const [name, viewport] of [['a phone', { width: 390, height: 844 }], ['a phone on its side', { width: 844, height: 390 }]]) {
    test(`on ${name} it sits at the bottom centre, just above the card`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await expectOnTop(page, 'Satellite')
      await expectOnTop(page, 'Play again')
      const { x, gap } = await spot(page)
      expect(Math.abs(x - viewport.width / 2)).toBeLessThanOrEqual(1)
      expect(gap).toBeGreaterThanOrEqual(4)
      expect(gap).toBeLessThanOrEqual(20)
    })
  }
})

test('round results have no switch', async ({ page }) => {
  await page.goto('/single')
  await startGame(page)
  await guess(page)
  await expect(button(page, 'Next round')).toBeVisible()
  await expect(button(page, 'Satellite')).toHaveCount(0)
})

test.describe('challenge leaderboard', () => {
  const roundTab = (page, name) => page.getByRole('tab', { name, exact: true })

  test('opens on Satellite, and the choice stays while changing tabs, without moving the map by animation', async ({ page }) => {
    await page.goto('/c/DNE22')
    await expect(roundTab(page, 'Final')).toBeVisible()
    await expect(button(page, 'Satellite')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => mapType(page)).toBe('hybrid')
    await page.evaluate(() => (window.testMaps.animated = []))
    await button(page, 'Map').click()
    expect(await mapType(page)).toBe('roadmap')
    await roundTab(page, 'R1').click()
    await roundTab(page, 'Final').click()
    expect(await mapType(page)).toBe('roadmap')
    await expect(button(page, 'Map')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Satellite').click()
    expect(await mapType(page)).toBe('hybrid')
    expect(await animated(page)).toEqual([])
  })

  // On a phone the leaderboard has no map, so no switch: see challenges.spec.js.
  for (const [name, viewport] of [['a wide screen', { width: 1440, height: 900 }], ['a tablet', { width: 768, height: 1024 }]]) {
    test(`on ${name} it's on top and leaves the card's buttons free`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/c/DNE22')
      await expect(roundTab(page, 'Final')).toBeVisible()
      await expectOnTop(page, 'Satellite')
      await expectOnTop(page, 'Map')
      // Top right, as on every screen bigger than a phone.
      const box = await page.getByRole('group', { name: 'Map type' }).boundingBox()
      expect(box.y).toBeLessThan(30)
      expect(viewport.width - (box.x + box.width)).toBeLessThan(80)
      await expect
        .poll(() =>
          roundTab(page, 'Final').evaluate((el) => {
            const r = el.getBoundingClientRect()
            return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          }),
        )
        .toBe(true)
      await expectFits(page)
    })
  }
})

test.describe('a long leaderboard on a small phone', () => {
  const place = { panoId: '40,-83', lat: 40, lng: -83 }
  const results = Object.fromEntries(
    Array.from({ length: 15 }, (_, i) => [i ? `p${i}` : "me", {
      name: i ? `Player ${i + 1}` : "Test Player", startedAt: 1, finishedAt: 2, total: 4000 - i,
      rounds: [{ lat: 41, lng: -84, distanceKm: 140, score: 4000 - i }],
    }]),
  )
  test.use({
    viewport: { width: 320, height: 568 },
    data: { challenges: { LNG22: {
      name: 'Lots of players', closesAt: Date.now() + 3_600_000,
      settings: { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 6 },
      locations: [place], results,
    } } },
  })

  test('the page scrolls to every player and the buttons below them', async ({ page }) => {
    await page.goto('/c/LNG22')
    await expect(page.getByRole('row')).toHaveCount(15)
    await expect(page.getByRole('group', { name: 'Map type' })).toHaveCount(0)
    // A long list starts under the Leaderboard / Map switch, with the same room as a short one.
    const toggle = await page.getByRole('group', { name: 'Show' }).boundingBox()
    const name = await page.getByText('Lots of players').boundingBox()
    expect(toggle.y).toBeLessThanOrEqual(16)
    expect(name.y - (toggle.y + toggle.height)).toBeLessThanOrEqual(40)
    // Back to menu stays pinned at the bottom while the list scrolls above it.
    await expect(button(page, 'Back to menu')).toBeInViewport({ ratio: 1 })
    const pinned = await button(page, 'Back to menu').boundingBox()
    await page.getByRole('row').last().scrollIntoViewIfNeeded()
    await page.getByText('Share this challenge').scrollIntoViewIfNeeded()
    await expect(page.getByRole('row').last()).toBeInViewport({ ratio: 1 })
    expect((await button(page, 'Back to menu').boundingBox()).y).toBeCloseTo(pinned.y, 0)
    // Nothing scrolls under it: the last line ends above the button's bar.
    const share = await page.getByText('Share this challenge').boundingBox()
    expect(share.y + share.height).toBeLessThanOrEqual(pinned.y - 8)
    await expect
      .poll(() => page.getByText('Share this challenge').evaluate((el) => {
        const r = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
      }))
      .toBe(true)
    await expectFits(page)
  })
})
