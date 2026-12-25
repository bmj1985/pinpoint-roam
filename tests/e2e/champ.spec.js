import { expect, test, useTallFont } from '../support/game.js'
import { boardCloses, dailyCode, dayIn, previousDay, TRACK_IDS, TRACKS } from '../../src/lib/daily.js'

// The reigning champ: each of the day's games names whoever won it yesterday, and how many days in a row they've held it.
const PLACE = { panoId: 'luke,1', lat: 10, lng: 20 }
const today = dayIn()
const ago = (days) => Array(days).fill().reduce(previousDay, today)
const result = (name, total, rounds) => ({
  name, startedAt: 1, finishedAt: 2, total, rounds: Array(rounds).fill({ lat: 11, lng: 20, distanceKm: 110, score: Math.round(total / rounds) }),
})
/** A day's board of one game, with these totals by player. */
const board = (day, track, totals) => ({
  [dailyCode(day, track)]: {
    daily: day, createdBy: 'luke', closesAt: boardCloses(day), settings: { ...TRACKS[track].settings, scoring: 8 },
    locations: Array(TRACKS[track].settings.rounds).fill(PLACE),
    results: Object.fromEntries(Object.entries(totals).map(([name, total]) => [name.split(' ')[0].toLowerCase(), result(name, total, TRACKS[track].settings.rounds)])),
  },
})
const LUKE = { 'Luke Johnson': 21000, 'Maria Gonzalez': 18000 }
const MARIA = { 'Luke Johnson': 15000, 'Maria Gonzalez': 18000 }
const champ = (page, game) => page.getByRole('group', { name: game }).getByRole('button', { name: /Reigning champ/ })
const roomToScroll = (page) => page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.querySelector('main').scrollHeight) - window.innerHeight)

test.describe('after days with players', () => {
  test.use({
    data: {
      // A streak in each game too, so the card is as full as it gets.
      players: { me: { streak: { count: 6, best: 6, lastDay: ago(1) }, streaks: { hare: { count: 2, best: 2, lastDay: ago(1) }, tortoise: { count: 2, best: 2, lastDay: ago(1) } } } },
      challenges: {
        // The Daily: Luke won the last three days, Maria the one before, Luke the one before that.
        ...board(ago(1), 'daily', LUKE), ...board(ago(2), 'daily', LUKE), ...board(ago(3), 'daily', LUKE), ...board(ago(4), 'daily', MARIA), ...board(ago(5), 'daily', LUKE),
        // Hare: Maria the last two days. Tortoise: Luke yesterday and three days ago, nobody in between.
        ...board(ago(1), 'hare', MARIA), ...board(ago(2), 'hare', MARIA),
        ...board(ago(1), 'tortoise', LUKE), ...board(ago(3), 'tortoise', LUKE),
      },
    },
  })

  test('each game names its reigning champ, and a run of wins as a title count', async ({ page }) => {
    await page.goto('/')
    await expect(champ(page, 'The Daily')).toHaveText(/Reigning champ:\s*Luke J\. · 3× title holder/)
    await expect(champ(page, 'Hare')).toHaveText(/^\W*Maria G\.\s2×$/)
    await expect(champ(page, 'Tortoise')).toHaveText(/^\W*Luke J\.$/)
    await expect(page.getByText("Yesterday's winners")).toHaveCount(0)
  })

  test("the note opens yesterday's board", async ({ page }) => {
    await page.goto('/')
    await champ(page, 'Hare').click()
    await expect(page).toHaveURL(`/c/${dailyCode(ago(1), 'hare')}`)
    await expect(page.getByRole('row', { name: /Maria G/ })).toBeVisible()
  })

  test('nothing about it moves', async ({ page }) => {
    await page.goto('/')
    await expect(champ(page, 'The Daily')).toBeVisible()
    expect(await page.getByRole('group', { name: "Today's dailies" }).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  })

  for (const [width, height] of [[1512, 794], [1280, 720], [1024, 700]]) for (const tall of [false, true]) {
    test(`the start card still fits a ${width} × ${height} window${tall ? ' in a taller font' : ''}`, async ({ page }) => {
      if (tall) await useTallFont(page)
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await expect(champ(page, 'The Daily')).toBeInViewport({ ratio: 1 })
      await expect(champ(page, 'Tortoise')).toBeInViewport({ ratio: 1 })
      await expect(page.getByRole('button', { name: 'Create a new challenge' })).toBeInViewport({ ratio: 1 })
      expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
    })
  }

  test('on a phone the notes stay inside the card', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto('/')
    await expect(champ(page, 'The Daily')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
})

test.describe('a shared first place', () => {
  test.use({ data: { challenges: { ...board(ago(1), 'daily', { 'Luke Johnson': 20000, 'Maria Gonzalez': 20000 }), ...board(ago(2), 'daily', LUKE) } } })
  test('names both champs, each with their own run', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('group', { name: 'The Daily' }).getByRole('button', { name: /Reigning champs/ })).toHaveText(/Reigning champs:\s*Luke J\. · 2× title holder & Maria G\.$/)
  })
})

test.describe('a day nobody finished', () => {
  test.use({ data: { challenges: { ...board(ago(1), 'daily', {}), ...board(ago(2), 'daily', LUKE) } } })
  test('has no champ', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Play: The Daily' })).toBeVisible()
    await expect(page.getByText(/Reigning/)).toHaveCount(0)
  })
})
