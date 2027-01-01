import { expect, expectFits, test } from '../support/game.js'
import { boardCloses, DAILY_SETTINGS, dailyCode, dailyName, FIRST_DAILY, longDate, nextDay, previousDay } from '../../src/lib/daily.js'

// Late enough for three past dailies, whenever the tests run.
const today = nextDay(nextDay(nextDay(FIRST_DAILY)))
const NOW = boardCloses(previousDay(today)) + 6 * 3_600_000
const HOUR = 3_600_000
const PLACE = { panoId: '40,-83', lat: 40, lng: -83 }
const settings = { region: 'usa', movement: 'none', rounds: 5, timeLimit: 0, speed: false, scoring: 7 }
const result = (name, total) => ({ name, startedAt: 1, finishedAt: 2, total, rounds: Array(5).fill({ lat: 41, lng: -84, distanceKm: 100, score: total / 5 }) })
const daily = (day, results) => ({ [dailyCode(day)]: {
  name: dailyName(day), daily: day, createdBy: 'luke', closesAt: boardCloses(day), settings: { ...DAILY_SETTINGS, scoring: 7 }, locations: Array(5).fill(PLACE), results,
} })
const yesterday = previousDay(today)
const past = {
  ...daily(yesterday, { luke: result('Luke Smith', 20000), ana: result('Ana Bell', 15000) }), // you didn't play
  ...daily(previousDay(yesterday), { me: result('Test Player', 16000), luke: result('Luke Smith', 12000) }),
  ...daily(FIRST_DAILY, { me: { name: 'Test Player', startedAt: 1, total: 0 } }), // nobody finished
  FAM22: { name: 'Family night', createdBy: 'me', closesAt: NOW - 20 * HOUR, settings, locations: Array(5).fill(PLACE), results: { me: result('Test Player', 9000), luke: result('Luke Smith', 14000) } },
  HID22: { name: 'Another group', createdBy: 'ana', closesAt: NOW - 2 * HOUR, settings, locations: Array(5).fill(PLACE), results: { ana: result('Ana Bell', 9000) } },
}
const rows = (page) => page.getByRole('listitem')
const pick = (page, name) => page.getByRole('button', { name, exact: true }).click()

const myChallenges = { me: { FAM22: past.FAM22.closesAt } }

test.use({ data: { challenges: past, myChallenges } })
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW })
  await page.clock.resume()
})

test('closed dailies and your own challenges, apart and newest first, without other groups\' games', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Past challenges' }).click()
  await expect(page).toHaveURL('/past')
  await expect(page.getByRole('heading', { name: 'Past challenges' })).toBeVisible()
  await expect(rows(page)).toHaveCount(3)
  const texts = await rows(page).allInnerTexts()
  expect(texts[0]).toMatch(/Luke S\. won.*2 finished/s)
  expect(texts[1]).toMatch(/You won.*2 finished/s)
  expect(texts[2]).toMatch(/Family night.*Luke S\. won.*you came 2nd of 2/s)
  await expect(page.getByRole('region', { name: 'Dailies' }).getByRole('listitem')).toHaveCount(2)
  await expect(page.getByRole('region', { name: 'Your challenges' }).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByText('Another group')).toHaveCount(0)
  await expect(page.getByText(longDate(FIRST_DAILY))).toHaveCount(0)
  // A date is smaller than the title over it, and another color.
  const look = (level) => page.getByRole('region', { name: 'Dailies' }).getByRole('heading', { level }).first()
    .evaluate((e) => ({ size: parseFloat(getComputedStyle(e).fontSize), color: getComputedStyle(e).color }))
  const [title, date] = [await look(2), await look(3)]
  expect(date.size).toBeLessThan(title.size)
  expect(date.color).not.toBe(title.color)
})

test('the switch shows dailies or your challenges', async ({ page }) => {
  await page.goto('/past')
  await pick(page, 'Daily')
  await expect(rows(page)).toHaveCount(2)
  await pick(page, 'My challenges')
  await expect(page.getByText('Family night')).toBeVisible()
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(0)
})

test('one opens its final leaderboard, and Back returns to the same list', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Past challenges' }).click()
  await pick(page, 'Daily')
  await rows(page).first().getByRole('button').click()
  await expect(page.getByText('Final standings')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL('/past')
  await expect(rows(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page).toHaveURL('/')
})

test('after a reload, a leaderboard opened from the list still says Back, and opened by its link says Home', async ({ page }) => {
  await page.goto('/past')
  await rows(page).first().getByRole('button').click()
  await expect(page.getByText('Final standings')).toBeVisible()
  const address = page.url()
  await page.reload()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL('/past')
  await page.goto(address)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page).toHaveURL('/')
})

test('all-time: under 20 games everyone is tied for 1st, and your challenges have their own board', async ({ page }) => {
  await page.goto('/past')
  await page.getByRole('tab', { name: 'All-time' }).click()
  await expect(page.getByText("You're tied for 1st: 19 games to be ranked")).toBeVisible()
  await expect(page.getByRole('row', { name: /Luke S\./ })).toContainText(/1\..*2 of 20 games · 1 win.*3,200/s)
  await expect(page.getByTestId('map')).toHaveCount(0)
})

test.describe('with enough games', () => {
  const more = Object.fromEntries(Array.from({ length: 19 }, (_, i) => `GAM${String.fromCharCode(65 + (i >> 3))}${2 + (i % 8)}`).map((code, i) => [code, {
    name: code, createdBy: 'luke', closesAt: NOW - (30 + i) * HOUR, settings, locations: Array(5).fill(PLACE),
    results: { me: result('Test Player', 15000), luke: result('Luke Smith', 10000) },
  }]))
  test.use({ data: {
    challenges: { ...past, ...more },
    myChallenges: { me: { ...myChallenges.me, ...Object.fromEntries(Object.entries(more).map(([code, c]) => [code, c.closesAt])) } },
  } })
  test('all-time ranks by average, with the games and wins', async ({ page }) => {
    await page.goto('/past')
    await page.getByRole('tab', { name: 'All-time' }).click()
    await pick(page, 'My challenges')
    const row = page.getByRole('row', { name: /Test P\./ })
    await expect(row).toContainText('🏆')
    await expect(row).toContainText(/20 games · 19 wins.*2,880/s)
    await expect(page.getByText('Your rank: 1st of 2')).toBeVisible()
  })
})

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 320, height: 640 } })
  test('everything fits', async ({ page }) => {
    await page.goto('/past')
    await expect(page.getByText('Family night')).toBeVisible()
    // One list, newest first.
    await expect(rows(page)).toHaveCount(3)
    await expect(rows(page).nth(1)).toContainText('Family night')
    await expect(page.getByRole('heading', { level: 3 })).toHaveText([longDate(yesterday), longDate(previousDay(yesterday))])
    await expect(page.getByRole('region')).toHaveCount(0)
    await expectFits(page)
    await page.getByRole('tab', { name: 'All-time' }).click()
    await expect(page.getByRole('row', { name: /Luke S\./ })).toBeVisible()
    await expectFits(page)
  })
})

test.describe('signed out', () => {
  test.use({ as: 'signed-out' })
  test('it asks for a sign-in', async ({ page }) => {
    await page.goto('/past')
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
    await expect(page.getByRole('tab')).toHaveCount(0)
  })
})
