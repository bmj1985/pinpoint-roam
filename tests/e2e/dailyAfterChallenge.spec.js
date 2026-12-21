import { expect, expectFits, guess, test } from '../support/game.js'
import { boardCloses, DAILY_SETTINGS, dailyCode, dailyName, dayIn, previousDay } from '../../src/lib/daily.js'

/** The card on a finished challenge that sends invited players to today's daily. */
const HOUR = 3_600_000
const PLACE = { panoId: '40,-83', lat: 40, lng: -83 }
const round = { lat: 41, lng: -84, distanceKm: 140, score: 4000 }
const result = (name, rounds) => ({ name, startedAt: 1, finishedAt: 2, total: 4000 * rounds, rounds: Array(rounds).fill(round) })
const started = { name: 'Test Player', startedAt: 1, total: 4000, rounds: [round] }

const today = dayIn()
const daily = (day, results = {}) => ({ [dailyCode(day)]: {
  name: dailyName(day), daily: day, createdBy: 'luke', closesAt: boardCloses(day),
  settings: { ...DAILY_SETTINGS, scoring: 7 }, locations: Array(5).fill(PLACE), results,
} })
const settings = { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 7 }
const both = { me: result('Test Player', 1), luke: result('Luke Smith', 1) }
const game = (fields) => ({ createdBy: 'luke', closesAt: Date.now() + HOUR, settings, locations: [PLACE], results: both, ...fields })
const games = {
  GST22: game({ name: 'Invited' }),
  NYT22: game({ name: 'Not played yet', results: { luke: both.luke } }),
  MNE22: game({ name: 'My own', createdBy: 'me' }),
  PST22: game({ name: 'Last week', closesAt: Date.now() - HOUR }),
  WCH22: game({ name: 'Only looking', closesAt: Date.now() - HOUR, results: { luke: both.luke } }),
}
/** The database: the games above, with today's daily and what's saved about the player. */
const data = (results, me) => ({ challenges: { ...games, ...daily(today, results) }, ...(me && { players: { me } }) })

const card = (page) => page.getByRole('region', { name: "Today's daily" })
const button = (page, name) => page.getByRole('button', { name, exact: true })
/** No card, once the leaderboard has had time to show one. */
async function expectNoCard(page) {
  await expect(button(page, 'Share my result')).toBeVisible()
  await page.waitForTimeout(700)
  await expect(card(page)).toHaveCount(0)
}

test.describe("today's daily not started", () => {
  test.use({ data: data({ luke: result('Luke Smith', 5) }) })

  test('an invited player who finishes is sent to it, and its button opens its start page', async ({ page }) => {
    await page.goto('/c/NYT22')
    await button(page, 'Start').click()
    await expect(page.getByTestId('street-view')).toBeVisible()
    await guess(page)
    await expect(card(page)).toHaveCount(0)
    await button(page, 'See the leaderboard').click()
    await expect(card(page)).toContainText("Today's daily is open: 5 rounds, the same places for everyone.")
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page).toHaveURL(`/c/${dailyCode(today)}`)
    await expect(page.getByRole('heading', { name: dailyName(today) })).toBeVisible()
    await expect(button(page, 'Start')).toBeEnabled()
    // Back returns to the challenge just played.
    await button(page, 'Back').click()
    await expect(page).toHaveURL('/c/NYT22')
    await expect(card(page)).toBeVisible()
  })

  test('its creator never sees it', async ({ page }) => {
    await page.goto('/c/MNE22')
    await expectNoCard(page)
  })

  test("someone who didn't play the challenge doesn't see it", async ({ page }) => {
    await page.goto('/c/WCH22')
    await expect(page.getByText('Final standings')).toBeVisible()
    await page.waitForTimeout(700)
    await expect(card(page)).toHaveCount(0)
  })

  test('it shows on one opened from Past challenges too', async ({ page }) => {
    await page.goto('/past')
    await page.getByRole('listitem').filter({ hasText: 'Last week' }).getByRole('button').click()
    await expect(page.getByText('Final standings')).toBeVisible()
    await expect(card(page).getByRole('button', { name: "Play today's daily" })).toBeVisible()
  })

  for (const [size, viewport] of [['a phone', { width: 390, height: 844 }], ['a small phone', { width: 320, height: 568 }], ['a computer', { width: 1280, height: 800 }]]) {
    test(`on ${size} it sits just above the buttons`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/c/GST22')
      const play = card(page).getByRole('button')
      await play.scrollIntoViewIfNeeded()
      await expect(play).toBeInViewport({ ratio: 1 })
      const box = await card(page).boundingBox()
      const share = await button(page, 'Share my result').boundingBox()
      expect(share.y - (box.y + box.height)).toBeGreaterThanOrEqual(8)
      expect(share.y - (box.y + box.height)).toBeLessThanOrEqual(24)
      await expectFits(page)
    })
  }
})

test.describe('nobody has opened today\'s daily yet', () => {
  test.use({ data: { challenges: games } })
  test('the button makes it, and opens it', async ({ page }) => {
    await page.goto('/c/GST22')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page).toHaveURL(`/c/${dailyCode(today)}`)
    await expect(button(page, 'Start')).toBeVisible()
  })
})

test.describe("today's daily finished", () => {
  test.use({ data: data({ me: result('Test Player', 5) }) })
  test('no card, on the challenge or on the daily itself', async ({ page }) => {
    await page.goto('/c/GST22')
    await expectNoCard(page)
    await page.goto(`/c/${dailyCode(today)}`)
    await expectNoCard(page)
  })
})

test.describe("an earlier daily", () => {
  const yesterday = previousDay(today)
  test.use({ data: { challenges: { ...daily(yesterday, { me: result('Test Player', 5) }), ...daily(today) } } })
  test("never shows it, though today's isn't played", async ({ page }) => {
    await page.goto(`/c/${dailyCode(yesterday)}`)
    await expectNoCard(page)
  })
})

test.describe('every round of it played, but its leaderboard not opened', () => {
  test.use({ data: data({ me: { ...result('Test Player', 5), finishedAt: undefined } }) })
  test('counts as finished: no card', async ({ page }) => {
    await page.goto('/c/GST22')
    await expectNoCard(page)
  })
})

test.describe("today's daily started", () => {
  test.use({ data: data({ me: started }) })
  test('the button says Finish, and carries on with it', async ({ page }) => {
    await page.goto('/c/GST22')
    await expect(card(page).getByRole('button')).toHaveText("Finish today's daily")
    await card(page).getByRole('button').click()
    await expect(page).toHaveURL(`/c/${dailyCode(today)}`)
    await expect(page.getByText('Round 1 / 5')).toBeVisible()
  })
})

test.describe('with a daily streak', () => {
  const streak = (count, lastDay) => ({ streak: { count, best: count, lastDay } })
  test.describe('still alive', () => {
    test.use({ data: data({}, streak(4, previousDay(today))) })
    test('the card says to keep it going', async ({ page }) => {
      await page.goto('/c/GST22')
      await expect(card(page)).toContainText("Keep your 🔥 4-day streak going with today's daily.")
      await expect(card(page)).not.toContainText('is open')
      await expect(card(page).getByRole('button', { name: "Play today's daily" })).toBeVisible()
    })
  })
  test.describe('already lost', () => {
    test.use({ data: data({}, streak(4, previousDay(previousDay(today)))) })
    test("the card doesn't mention it", async ({ page }) => {
      await page.goto('/c/GST22')
      await expect(card(page)).toContainText("Today's daily is open")
      await expect(card(page)).not.toContainText('🔥')
    })
  })
})

test.describe("with the day's map loads used up", () => {
  test.use({ data: data({}), loads: { maps: 200, viewers: 100 } })
  test('no card: the daily could not be played', async ({ page }) => {
    await page.goto('/c/GST22')
    await expectNoCard(page)
  })
})

test.describe("today is the player's own date", () => {
  const DAY = '2027-01-12'
  const EVE = previousDay(DAY)
  test.use({ timezoneId: 'America/Denver', data: { challenges: { ...games, ...daily(EVE, { me: result('Test Player', 5) }), ...daily(DAY) } } })
  test('the finished daily counts until their midnight, then the card shows the next one', async ({ page }) => {
    await page.clock.install({ time: new Date(`${DAY}T06:59:50Z`) }) // 11:59:50 PM in Denver
    await page.clock.resume()
    await page.goto('/c/GST22')
    await expect(button(page, 'Share my result')).toBeVisible()
    await expect(card(page)).toHaveCount(0)
    await expect(card(page).getByRole('button', { name: "Play today's daily" })).toBeVisible({ timeout: 15_000 })
  })
})
