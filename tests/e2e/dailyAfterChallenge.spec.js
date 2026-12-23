import { expect, expectFits, guess, test } from '../support/game.js'
import { boardCloses, DAILY_SETTINGS, dailyCode, dailyName, dayIn, previousDay } from '../../src/lib/daily.js'

/** The card on a finished challenge that tells everyone who hasn't started today's daily where to find it. */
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

const card = (page) => page.getByRole('region', { name: "Today's dailies" })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const goHome = (page) => card(page).getByRole('button', { name: 'Go Home to play' })
/** No card, once the leaderboard has had time to show one. */
async function expectNoCard(page) {
  await expect(button(page, 'Share my result')).toBeVisible()
  await page.waitForTimeout(700)
  await expect(card(page)).toHaveCount(0)
}

test.describe("today's daily not started", () => {
  test.use({ data: data({ luke: result('Luke Smith', 5) }) })

  test('a player who finishes is told about it, and its button goes Home, where the daily is outlined for that visit', async ({ page }) => {
    await page.goto('/c/NYT22')
    await button(page, 'Start').click()
    await expect(page.getByTestId('street-view')).toBeVisible()
    await guess(page)
    await expect(card(page)).toHaveCount(0)
    await button(page, 'See the leaderboard').click()
    await expect(card(page)).toContainText("There are three new dailies every day on the Home screen, with the same places for everyone.")
    await goHome(page).click()
    await expect(page).toHaveURL('/')
    const daily = page.getByRole('group', { name: "Today's dailies" })
    await expect(daily).toHaveCSS('outline-style', 'solid')
    await expect(daily).toHaveCSS('animation-name', 'none') // still: motion makes some people sick
    await expect(daily.getByRole('button', { name: 'Play: Hare' })).toBeInViewport({ ratio: 1 })
    // The browser's Back button returns to the challenge just played.
    await page.goBack()
    await expect(page).toHaveURL('/c/NYT22')
    await expect(card(page)).toBeVisible()
    // An ordinary visit Home has no outline.
    await button(page, 'Home').click()
    await expect(page).toHaveURL('/')
    await expect(daily).toBeVisible()
    await expect(daily).toHaveCSS('outline-style', 'none')
  })

  test('the outline is gone after a look at another tab, or a reload', async ({ page }) => {
    const daily = page.getByRole('group', { name: "Today's dailies" })
    for (const leave of [
      async () => { await page.getByRole('tab', { name: 'Single player' }).click(); await page.getByRole('tab', { name: 'Challenge' }).click() },
      () => page.reload(),
    ]) {
      await page.goto('/c/GST22')
      await goHome(page).click()
      await expect(daily).toHaveCSS('outline-style', 'solid')
      await leave()
      await expect(daily).toHaveCSS('outline-style', 'none')
    }
  })

  test("the challenge's creator sees it too", async ({ page }) => {
    await page.goto('/c/MNE22')
    await expect(goHome(page)).toBeVisible()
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
    await goHome(page).click()
    await expect(page).toHaveURL('/') // though Back would go to Past challenges
    await expect(page.getByRole('group', { name: "Today's dailies" })).toBeVisible()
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

test.describe("today's daily finished", () => {
  test.use({ data: data({ me: result('Test Player', 5) }) })
  test('no card, on the challenge or on the daily itself', async ({ page }) => {
    await page.goto('/c/GST22')
    await expectNoCard(page)
    await page.goto(`/c/${dailyCode(today)}`)
    await expectNoCard(page)
  })
})

test.describe('another daily track started', () => {
  const lightning = { ...daily(today, { me: started })[dailyCode(today)], name: dailyName(today, 'lightning') }
  test.use({ data: { challenges: { ...games, [dailyCode(today, 'lightning')]: lightning } } })
  test('no card', async ({ page }) => {
    await page.goto('/c/GST22')
    await expectNoCard(page)
  })
})

test.describe("today's daily started, but not finished", () => {
  test.use({ data: data({ me: started }) })
  test('no card', async ({ page }) => {
    await page.goto('/c/GST22')
    await expectNoCard(page)
  })
})

test.describe("many past dailies, but not today's", () => {
  const TODAY = '2027-01-20'
  const days = [TODAY]
  while (days.length < 10) days.push(previousDay(days.at(-1)))
  const past = Object.assign({}, ...days.slice(1).map((day) => daily(day, { me: result('Test Player', 5) })))
  test.use({ timezoneId: 'America/Denver', data: {
    challenges: { ...games, ...past, ...daily(TODAY) },
    players: { me: { streak: { count: 9, best: 9, lastDay: days[1] } } },
  } })
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2027-01-21T06:30:00Z') }) // 11:30 PM in Denver, still their today
    await page.clock.resume()
  })
  test('the card shows, with the same words', async ({ page }) => {
    await page.goto('/c/GST22')
    await expect(card(page)).toContainText("There are three new dailies every day on the Home screen, with the same places for everyone.")
  })
  test("never on a daily's own board", async ({ page }) => {
    await page.goto(`/c/${dailyCode(days[1])}`)
    await expectNoCard(page)
  })
})

test.describe("with the day's map loads used up", () => {
  test.use({ data: data({}), loads: { maps: 200, viewers: 100 } })
  test('no card: the daily could not be played', async ({ page }) => {
    await page.goto('/c/GST22')
    await expectNoCard(page)
  })
})
