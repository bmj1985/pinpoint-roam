import { answer, expect, expectFits, guess, openNewChallenge, placePin, startGame, tab, test } from '../support/game.js'
import { boardCloses, DAILY_SETTINGS, dailyCode, dayIn, previousDay } from '../../src/lib/daily.js'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const COLUMBUS = { lat: 40, lng: -83 }
const MADRID = { lat: 40.4, lng: -3.7 }
const MID_ATLANTIC = { lat: 40, lng: -40 }

test.describe('the result says which country it was', () => {
  const HOUR = 3_600_000
  const settings = { rounds: 3, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 7 }
  const place = { panoId: '40,-83', ...COLUMBUS }
  test.use({ data: { challenges: {
    WRD22: { name: 'Around the world', closesAt: Date.now() + HOUR, settings, locations: [place, place, place] },
    USA22: { name: 'State by state', closesAt: Date.now() + HOUR, settings: { ...settings, region: 'usa' }, locations: [place, place, place] },
  } } })

  test('in a challenge, with the country the pin was in', async ({ page }) => {
    await page.goto('/c/WRD22')
    await button(page, 'Start').click()
    const where = page.getByTestId('where')
    await guess(page, MADRID)
    await expect(where).toHaveText('United States of America Your pin was in Spain')
    await button(page, 'Next round').click()
    await guess(page, MID_ATLANTIC)
    await expect(where).toHaveText('United States of America')
    await button(page, 'Next round').click()
    await guess(page, { lat: 34, lng: -118 })
    await expect(where).toHaveText('United States of America ✓ Right country')
  })

  test('by state in the United States', async ({ page }) => {
    await page.goto('/c/USA22')
    await button(page, 'Start').click()
    await guess(page, { lat: 34, lng: -118 })
    await expect(page.getByTestId('where')).toHaveText('Ohio Your pin was in California')
    await button(page, 'Next round').click()
    await guess(page, { lat: 41, lng: -82.5 })
    await expect(page.getByTestId('where')).toHaveText('Ohio ✓ Right state')
  })

  test('in single player too', async ({ page }) => {
    await page.goto('/single')
    await startGame(page)
    await guess(page, await answer(page))
    await expect(page.getByTestId('where')).toContainText('✓ Right country')
  })

  test('Famous places already name the country with the landmark', async ({ page }) => {
    await page.goto('/single')
    await startGame(page, { region: 'famous' })
    await guess(page, MADRID)
    await expect(button(page, 'Next round')).toBeVisible()
    await expect(page.getByTestId('where')).toHaveCount(0)
  })
})

test.describe('the Enter key', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/single')
    await startGame(page)
  })

  test('sends the guess, then goes to the next round', async ({ page }) => {
    await placePin(page)
    await page.keyboard.press('Enter')
    await expect(button(page, 'Next round')).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByText('Round 2 / 3')).toBeVisible()
  })

  test('does nothing without a pin, or while held down', async ({ page }) => {
    await page.keyboard.press('Enter')
    await expect(page.getByText('Round 1 / 3')).toBeVisible()
    await placePin(page)
    await page.keyboard.down('Enter')
    await page.keyboard.down('Enter') // a repeat
    await expect(button(page, 'Next round')).toBeVisible()
    await page.keyboard.down('Enter')
    await expect(button(page, 'Next round')).toBeVisible()
  })

  test('leaves an open window alone', async ({ page }) => {
    await guess(page)
    await page.getByRole('button', { name: 'How scoring works' }).click()
    const dialog = page.getByRole('dialog', { name: 'How scoring works' })
    await dialog.getByRole('heading', { name: 'How scoring works' }).click()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    await expect(button(page, 'Next round')).toBeVisible()
  })
})

test('the arrow keys switch tabs', async ({ page }) => {
  await page.goto('/')
  await tab(page, 'Challenge').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL('/single')
  await expect(tab(page, 'Single player')).toBeFocused()
  await page.keyboard.press('ArrowRight') // round to the first
  await expect(tab(page, 'Challenge')).toHaveAttribute('aria-selected', 'true')
})

test.describe('an invited player who is signed out', () => {
  test.use({ as: 'signed-out' })
  test('is told about the invitation above the sign-in button, not in an error', async ({ page }) => {
    await page.goto('/c/NEW22')
    const invite = page.getByRole('status').filter({ hasText: "You're invited to a challenge" })
    await expect(invite).toContainText('Sign in with Google to open challenge NEW22.')
    const signIn = button(page, 'Sign in with Google')
    expect((await invite.boundingBox()).y).toBeLessThan((await signIn.boundingBox()).y)
    await expect(page.getByText('Sign in with Google to open challenge NEW22.')).toHaveCount(1)
  })
})

test('a challenge nobody has finished says so', async ({ page }) => {
  await page.goto('/c/NEW22')
  await expect(page.getByText('Nobody has finished yet.')).toBeVisible()
  await expect(page.getByText(/1 round ·/)).toBeVisible()
})

for (const width of [320, 390]) {
  test.describe(`a ${width}px phone`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true })

    test('fits the start screen, with the daily near the top', async ({ page }) => {
      await page.goto('/')
      const daily = button(page, 'Play: The Daily')
      await expect(daily).toBeVisible()
      await expectFits(page)
      if (width === 390) expect((await daily.boundingBox()).y).toBeLessThan(440)
      await openNewChallenge(page)
      await expectFits(page)
    })

    test.describe('small buttons', () => {
      const day = previousDay(dayIn())
      test.use({ data: { challenges: { [dailyCode(day)]: { daily: day, closesAt: boardCloses(day), settings: DAILY_SETTINGS, locations: [], results: { luke: { name: 'Luke Smith', finishedAt: 2, total: 1, rounds: [] } } } } } })
      test('the small buttons are big enough to tap', async ({ page }) => {
        await page.goto('/')
        await openNewChallenge(page)
        // A tap this far above or below the middle still lands on the button.
        const tappable = (locator, reach) => locator.evaluate((el, reach) => {
          el.scrollIntoView({ block: 'center' })
          const { left, top, width, height } = el.getBoundingClientRect()
          return [-reach, reach].every((dy) => el.contains(document.elementFromPoint(left + width / 2, top + height / 2 + dy)))
        }, reach)
        for (const name of ['How scoring works', 'How to play', 'Sign out', 'Delete New one']) expect(await tappable(page.getByRole('button', { name, exact: true }), 17), name).toBe(true)
        expect(await tappable(button(page, '5 min'), 15)).toBe(true)
        // The ticker, once stopped: a name on it that's moving can slide out of sight in the middle of a check.
        expect(await tappable(button(page, 'Stop the ticker'), 17)).toBe(true)
        await button(page, 'Stop the ticker').click()
        expect(await tappable(button(page, "Yesterday's results: The Daily"), 17)).toBe(true)
      })
    })
  })
}

test('the Street View buttons stay clear of the enlarged map', async ({ page }) => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 1100, height: 800 }]) {
    await page.setViewportSize(viewport)
    await page.goto('/single')
    await startGame(page)
    await page.getByTitle('Click to enlarge the map').click()
    const map = await page.getByTestId('map').boundingBox()
    for (const each of await page.getByRole('toolbar', { name: 'Street View controls' }).getByRole('button').all()) {
      const box = await each.boundingBox()
      expect(box.x + box.width).toBeLessThanOrEqual(map.x)
    }
  }
})

test('the background covers the window however far the page scrolls', async ({ page }) => {
  // iPhones ignore background-attachment: fixed, so the colours sit on a fixed layer instead.
  await page.goto('/')
  const layer = await page.evaluate(() => {
    const { position, backgroundImage } = getComputedStyle(document.body, '::before')
    return { position, gradient: backgroundImage.startsWith('linear-gradient') }
  })
  expect(layer).toEqual({ position: 'fixed', gradient: true })
})
