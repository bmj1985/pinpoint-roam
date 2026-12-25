import { expect, expectFits, test, useTallFont } from '../support/game.js'
import { boardCloses, dailyCode, dayIn, previousDay, TRACK_IDS, TRACKS } from '../../src/lib/daily.js'

// "Yesterday's top 3": a ticker tape across the top of the start screen, with the three best of The Daily, Hare and Tortoise.
const PLACE = { panoId: 'luke,1', lat: 10, lng: 20 }
const today = dayIn()
const yesterday = previousDay(today)
const result = (name, total, rounds, more = {}) => ({
  name, startedAt: 1, finishedAt: 2, total, rounds: Array(rounds).fill({ lat: 11, lng: 20, distanceKm: 110, score: Math.round(total / rounds) }), ...more,
})
const board = (day, track, results) => ({
  [dailyCode(day, track)]: {
    daily: day, createdBy: 'luke', closesAt: boardCloses(day), settings: { ...TRACKS[track].settings, scoring: 8 },
    locations: Array(TRACKS[track].settings.rounds).fill(PLACE), results,
  },
})
const NAMES = ['Brandon Johnson', 'Luke Johnson', 'Maria Gonzalez', 'Ann Lee']
/** Yesterday's boards: four finished The Daily (and one only started it), three Hare, and two Tortoise. */
const played = Object.assign({}, ...TRACK_IDS.map((track, k) => board(yesterday, track, {
  ...Object.fromEntries(NAMES.slice(0, 4 - k).map((name, i) => [`u${i}`, result(name, 21345 - i * 2111 - k * 500, TRACKS[track].settings.rounds)])),
  ...(k === 0 && { late: { name: 'Zed Late', startedAt: 1, total: 4999, rounds: [{ lat: 1, lng: 2, distanceKm: 1, score: 4999 }] } }),
})))
const section = (page) => page.getByRole('complementary', { name: "Yesterday's top 3", exact: true })
/** The part that moves: both copies of the tape. */
const tape = (page) => section(page).locator('[data-tape] > div')
const moving = (page) => tape(page).first().evaluate((el) => { const s = getComputedStyle(el); return s.animationName !== 'none' && s.animationPlayState === 'running' })
const game = (page, name) => page.getByRole('list', { name: `Yesterday's top 3: ${name}` })

test.describe('after a day with players', () => {
  test.use({ data: { challenges: played } })

  test('each game lists its three best with their scores, best first, and nobody who did not finish', async ({ page }) => {
    await page.goto('/')
    await expect(section(page)).toBeVisible()
    await expect(game(page, 'The Daily').getByRole('listitem')).toHaveText([/Brandon J\..*21,345/, /Luke J\..*19,234/, /Maria G\..*17,123/])
    await expect(game(page, 'Hare').getByRole('listitem')).toHaveText([/Brandon J\./, /Luke J\./, /Maria G\./])
    await expect(game(page, 'Tortoise').getByRole('listitem')).toHaveText([/Brandon J\./, /Luke J\./])
    await expect(tape(page).first()).not.toContainText('Ann')
    await expect(tape(page).first()).not.toContainText('Zed')
  })

  test("a game's name opens its whole board", async ({ page }) => {
    await page.goto('/')
    await section(page).locator('[data-tape]').hover() // which stops it, as a pointer on its way to a name does
    await page.getByRole('button', { name: "Yesterday's results: Hare" }).click()
    await expect(page).toHaveURL(`/c/${dailyCode(yesterday, 'hare')}`)
    await expect(page.getByRole('row', { name: /Brandon J/ })).toContainText('20,845')
  })

  test('it runs across the very top, on both tabs, and only on the start screen', async ({ page }) => {
    for (const path of ['/', '/single']) {
      await page.goto(path)
      await expect(section(page)).toBeVisible()
      const [bar, title] = [await section(page).boundingBox(), await page.getByRole('heading', { name: 'luke is n00b' }).boundingBox()]
      expect(bar.y).toBe(0)
      expect(bar.width).toBe(page.viewportSize().width)
      expect(bar.y + bar.height).toBeLessThan(title.y)
    }
    await page.goto('/past')
    await expect(page.getByRole('heading', { name: 'Past challenges' })).toBeVisible()
    await expect(section(page)).toHaveCount(0)
  })

  test('it moves at an even pace, and the second copy is neither read out nor tabbed to', async ({ page }) => {
    await page.goto('/')
    await expect(tape(page)).toHaveCount(2)
    expect(await moving(page)).toBe(true)
    expect(await tape(page).first().evaluate((el) => getComputedStyle(el).animationTimingFunction)).toBe('linear')
    await expect(tape(page).nth(1)).toHaveAttribute('aria-hidden', 'true')
    await expect(tape(page).nth(1)).toHaveAttribute('inert', '')
    await expect(page.getByRole('button', { name: "Yesterday's results: Hare" })).toHaveCount(1)
  })

  test('it stops under the pointer, and its button stops it for good', async ({ page }) => {
    await page.goto('/')
    await expect(section(page)).toBeVisible()
    await section(page).locator('[data-tape]').hover()
    expect(await moving(page)).toBe(false)
    await page.mouse.move(600, 400)
    expect(await moving(page)).toBe(true)
    await page.getByRole('button', { name: 'Stop the ticker' }).click()
    expect(await moving(page)).toBe(false)
    await expect(tape(page).nth(1)).toBeHidden()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Start the ticker' })).toBeVisible()
    expect(await moving(page)).toBe(false)
    // Stopped, it scrolls by hand.
    expect(await section(page).locator('[data-tape]').evaluate((el) => getComputedStyle(el).overflowX)).toBe('auto')
    await page.getByRole('button', { name: 'Start the ticker' }).click()
    expect(await moving(page)).toBe(true)
  })

  test.describe('on a device that asks for less motion', () => {
    test.use({ reducedMotion: 'reduce' })
    test('it never moves, and scrolls by hand instead', async ({ page }) => {
      await page.goto('/')
      await expect(game(page, 'The Daily')).toBeVisible()
      expect(await moving(page)).toBe(false)
      await expect(tape(page).nth(1)).toBeHidden()
      await expect(page.getByRole('button', { name: /the ticker/ })).toBeHidden()
      expect(await section(page).locator('[data-tape]').evaluate((el) => getComputedStyle(el).overflowX)).toBe('auto')
    })
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    test('it stays inside the screen, above the card', async ({ page }) => {
      await page.goto('/')
      await expect(section(page)).toBeVisible()
      await expectFits(page)
      const [bar, title] = [await section(page).boundingBox(), await page.getByRole('heading', { name: 'luke is n00b' }).boundingBox()]
      expect(bar.y + bar.height).toBeLessThan(title.y)
      expect(bar.width).toBe(390)
    })
  })

  test.describe('with a long list of open challenges', () => {
    const HOUR = 3_600_000
    const many = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`MNE2${i + 2}`, {
      name: `Mine number ${i + 1}`, createdBy: 'me', createdAt: Date.now() - HOUR, closesAt: Date.now() + 20 * HOUR,
      settings: { region: 'world', movement: 'move', rounds: 5, timeLimit: 300, speed: false, scoring: 8 }, locations: Array(5).fill(PLACE), results: {},
    }]))
    test.use({ data: { challenges: { ...played, ...many } } })
    const roomToScroll = (page) => page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.querySelector('main').scrollHeight) - window.innerHeight)
    for (const tall of [false, true]) for (const [width, height] of [[1024, 700], [1280, 720], [1280, 800], [1512, 794], [1920, 1000]])
      test(`the start card still fits a ${width} by ${height} window${tall ? ', in a taller font' : ''}`, async ({ page }) => {
        if (tall) await useTallFont(page)
        await page.setViewportSize({ width, height })
        await page.goto('/')
        await expect(page.getByText(/Mine number 1(?!\d)/).first()).toBeVisible()
        await expect(section(page)).toBeInViewport({ ratio: 1 })
        await expect(page.getByRole('button', { name: 'Create a new challenge' })).toBeInViewport({ ratio: 1 })
        expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
      })
  })
})

test.describe('the same total', () => {
  test.use({ data: { challenges: board(yesterday, 'daily', {
    far: result('Far Off', 20000, 5),
    near: { ...result('Near By', 20000, 5), rounds: Array(5).fill({ lat: 10, lng: 20, distanceKm: 1, score: 4000 }) },
  }) } })
  test('goes to whoever was closer, as on the leaderboard', async ({ page }) => {
    await page.goto('/')
    await expect(game(page, 'The Daily').getByRole('listitem')).toHaveText([/Near B\./, /Far O\./])
    await expect(game(page, 'Hare')).toHaveCount(0) // nobody played it
  })
})

test.describe('at midnight', () => {
  const DAY = '2027-01-12'
  test.use({ timezoneId: 'America/Denver', data: { challenges: { ...board(previousDay(DAY), 'daily', { luke: result('Luke Smith', 20000, 5) }), ...board(DAY, 'daily', {}) } } })
  test("today's finished board becomes yesterday's top 3 by itself", async ({ page }) => {
    await page.clock.install({ time: new Date(`${DAY}T06:59:57Z`) }) // 11:59:57 PM the evening before
    await page.clock.resume()
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Play: The Daily' })).toBeVisible()
    await expect(section(page)).toHaveCount(0)
    await expect(game(page, 'The Daily')).toContainText('Luke S.', { timeout: 10_000 })
  })
})
