import { database, expect, test } from '../support/game.js'
import { DAILY_SETTINGS, boardCloses, dailyCode, dailyName, dayIn, previousDay } from '../../src/lib/daily.js'

const HOUR = 3_600_000
const PARIS = { panoId: 'paris', lat: 48.85, lng: 2.35 }
const today = dayIn()
const yesterday = previousDay(today)
const near = { lat: 48.851, lng: 2.35, distanceKm: 0.11, score: 5000 }
const far = { lat: 40, lng: 2, distanceKm: 980, score: 3000 }
const result = (name, rounds) => ({ name, startedAt: 1, finishedAt: 2, total: rounds.reduce((s, r) => s + r.score, 0), rounds })
const dailyToday = (results) => ({
  [dailyCode(today)]: {
    name: dailyName(today), daily: today, createdBy: 'luke', closesAt: boardCloses(today),
    settings: { ...DAILY_SETTINGS, scoring: 7 }, locations: Array(5).fill(PARIS), results,
  },
})
const toast = (page) => page.getByRole('status').filter({ hasText: 'New badge' })
const player = async (page) => (await database(page)).data.players?.me

test.describe('finishing the daily', () => {
  test.use({
    data: {
      challenges: {
        ...dailyToday({ me: result('Test Player', [near, far, far, far, far]), luke: result('Luke Smith', Array(5).fill(far)) }),
        [dailyCode(today, 'hare')]: dailyToday({ me: result('Test Player', [near, far, far, far, far]) })[dailyCode(today)],
      },
      players: { me: { streak: { count: 6, best: 6, lastDay: yesterday } }, luke: { streak: { count: 3, best: 4, lastDay: today } } },
    },
  })

  test('adds a day to your streak and gives the badges it earned, once', async ({ page }) => {
    await page.goto(`/c/${dailyCode(today)}`)
    await expect(toast(page)).toContainText('Spot on')
    await expect(toast(page)).toContainText('Week streak')
    await expect.poll(() => player(page)).toMatchObject({
      streak: { count: 7, best: 7, lastDay: today },
      badges: { 'spot-on': 2, 'streak-7': 2 }, // when the game was finished, not when its board was opened
      countries: { France: true },
      close: { [dailyCode(today)]: { mi1: 1 } },
    })
    await toast(page).getByRole('button', { name: 'Close' }).click()
    await expect(toast(page)).toHaveCount(0)
    await page.reload()
    await expect(page.getByText('Leaderboard', { exact: true })).toBeVisible()
    await expect(toast(page)).toHaveCount(0)
    expect((await player(page)).streak.count).toBe(7)
  })

  test('a featured game finished the same day leaves the streak as it is, and starts its own', async ({ page }) => {
    await page.goto(`/c/${dailyCode(today)}`)
    await expect.poll(async () => (await player(page)).streak.count).toBe(7)
    await page.goto(`/c/${dailyCode(today, 'hare')}`)
    await expect(page.getByText('Leaderboard', { exact: true })).toBeVisible()
    await expect.poll(async () => (await player(page)).close).toHaveProperty(dailyCode(today, 'hare')) // saved by now
    expect(await player(page)).toMatchObject({ streak: { count: 7, best: 7, lastDay: today }, streaks: { hare: { count: 1, best: 1, lastDay: today } } })
  })

  test('the daily leaderboard shows streaks of 2 days or more beside names', async ({ page }) => {
    await page.goto(`/c/${dailyCode(today)}`)
    await expect(page.getByRole('row', { name: /Luke S\./ })).toContainText('🔥3')
    await expect(page.getByRole('row', { name: /Test P\./ })).toContainText('🔥7') // with today's added
  })

  test("a friend's streak goes up on a board that's already open", async ({ page }) => {
    await page.goto(`/c/${dailyCode(today)}`)
    const luke = page.getByRole('row', { name: /Luke S\./ })
    await expect(page.getByRole('row', { name: /Test P\./ })).toContainText('🔥7') // your own has settled
    await expect(luke).toContainText('🔥3')
    await page.evaluate(async (lastDay) => {
      const { set } = await import('/tests/support/database.js')
      await set('players/luke/streak', { count: 4, best: 4, lastDay })
    }, today)
    await expect(luke).toContainText('🔥4')
  })

  test("the day's streak is saved with the result", async ({ page }) => {
    await page.goto(`/c/${dailyCode(today)}`)
    await expect.poll(async () => (await database(page)).data.challenges[dailyCode(today)].results.me.streak).toBe(7)
  })
})

test.describe("an earlier day's board", () => {
  const then = [far, far, far, far, far]
  test.use({
    data: {
      challenges: { [dailyCode(yesterday)]: {
        ...dailyToday()[dailyCode(today)], name: dailyName(yesterday), daily: yesterday, closesAt: boardCloses(yesterday),
        results: { me: { ...result('Test Player', then), streak: 5 }, luke: result('Luke Smith', then), ana: { ...result('Ana Bell', then), streak: 8 } },
      } },
      // Mine has gone on since, Luke's too but without one saved that day, and Ana's is long over.
      players: { me: { streak: { count: 6, best: 6, lastDay: today } }, luke: { streak: { count: 13, best: 13, lastDay: today } }, ana: { streak: { count: 1, best: 8, lastDay: today } } },
    },
  })
  test('shows streaks as they were that day', async ({ page }) => {
    await page.goto(`/c/${dailyCode(yesterday)}`)
    await expect(page.getByRole('row', { name: /Test P\./ })).toContainText('🔥5')
    await expect(page.getByRole('row', { name: /Luke S\./ })).toContainText('🔥12')
    await expect(page.getByRole('row', { name: /Ana B\./ })).toContainText('🔥8')
  })
})

test.describe('countries on the badges', () => {
  const LIMA = { panoId: 'lima', lat: -12.05, lng: -77.04 }
  const TOKYO = { panoId: 'tokyo', lat: 35.68, lng: 139.69 }
  const inPeru = { lat: -13.5, lng: -72, distanceKm: 570, score: 3700 }
  test.use({
    data: {
      challenges: {
        PNS22: {
          name: 'Pins', createdAt: Date.now() - HOUR, closesAt: Date.now() + HOUR,
          settings: { region: 'world', movement: 'move', rounds: 3, timeLimit: 60, speed: false, scoring: 7 }, locations: [PARIS, LIMA, TOKYO],
          results: { me: result('Test Player', [{ lat: 52.5, lng: 13.4, distanceKm: 880, score: 3200 }, inPeru, { timedOut: true, score: 0 }]) },
        },
      },
    },
  })
  test('count only when your pin was in the right country', async ({ page }) => {
    await page.goto('/c/PNS22')
    await expect.poll(async () => (await player(page))?.countries).toEqual({ Peru: true })
    expect((await player(page)).right).toEqual({ PNS22: 1 })
    expect((await player(page)).close).toBeUndefined()
  })
})

test.describe('right guesses', () => {
  test.use({
    data: {
      challenges: dailyToday({ me: result('Test Player', Array(5).fill({ ...far, lat: 45.76, lng: 4.84 })) }),
      players: { me: { right: { OLD22: 48 }, countries: { France: true } } },
    },
  })
  test('a level reached shows once, and the board opened again adds nothing', async ({ page }) => {
    await page.goto(`/c/${dailyCode(today)}`)
    await expect(toast(page)).toContainText('New badge: Right guesses: Bronze')
    const saved = { OLD22: 48, [dailyCode(today)]: 5 }
    await expect.poll(async () => (await player(page))?.right).toEqual(saved)
    await page.reload()
    await expect(page.getByText('Leaderboard', { exact: true })).toBeVisible()
    await expect(toast(page)).toHaveCount(0)
    expect((await player(page)).right).toEqual(saved)
  })
})

test.describe('a featured game', () => {
  test.use({ data: {
    challenges: { [dailyCode(today, 'hare')]: dailyToday({ me: result('Test Player', Array(5).fill(far)) })[dailyCode(today)] },
    players: { me: { streak: { count: 3, best: 5, lastDay: yesterday }, streaks: { hare: { count: 2, best: 4, lastDay: yesterday } } } },
  } })
  test("keeps its own streak going, and not The Daily's", async ({ page }) => {
    await page.goto(`/c/${dailyCode(today, 'hare')}`)
    await expect.poll(async () => (await player(page)).streaks.hare).toEqual({ count: 3, best: 4, lastDay: today })
    expect((await player(page)).streak).toEqual({ count: 3, best: 5, lastDay: yesterday })
    await page.goto('/')
    await expect(page.getByRole('group', { name: 'Hare' })).toContainText('🔥 3 days')
    await expect(page.getByRole('group', { name: 'The Daily' })).toContainText('🔥 3 days in a row')
    await page.goto('/badges')
    await expect(page.getByText('🐇 Hare 3 days')).toBeVisible()
  })
})

test.describe('the Daily card', () => {
  test.use({ data: { players: { me: { streak: { count: 3, best: 5, lastDay: yesterday } } } } })
  test('shows your streak while today can keep it going', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('group', { name: "Today's dailies" })).toContainText('🔥 3 days in a row')
  })
})

test.describe('winning', () => {
  test.use({
    data: {
      challenges: {
        WON22: {
          name: 'Won one', createdAt: Date.now() - 5 * HOUR, closesAt: Date.now() - HOUR,
          settings: { region: 'world', movement: 'move', rounds: 1, timeLimit: 0, speed: false, scoring: 7 }, locations: [PARIS],
          results: { me: result('Test Player', [far]), luke: result('Luke Smith', [{ ...far, score: 100, distanceKm: 5000 }]) },
        },
      },
    },
  })
  test('coming first in a closed challenge with others counts a win', async ({ page }) => {
    await page.goto('/c/WON22')
    await expect(toast(page)).toContainText('First win')
    await expect.poll(async () => (await player(page))?.wins).toEqual({ WON22: 2 })
    expect((await player(page)).badges).toEqual({ 'first-win': 2 }) // when the game was finished, not when its board was opened
  })
  test.describe('without opening the leaderboard before it closed', () => {
    const closesAt = Date.now() - 50 * HOUR
    test.use({
      data: {
        challenges: {
          WON24: {
            name: 'Won unseen', createdAt: closesAt - 5 * HOUR, closesAt,
            settings: { region: 'world', movement: 'move', rounds: 1, timeLimit: 0, speed: false, scoring: 7 }, locations: [PARIS],
            results: { me: { ...result('Test Player', [far]), finishedAt: null }, luke: result('Luke Smith', [{ ...far, score: 100, distanceKm: 5000 }]) },
          },
        },
      },
    })
    test('dates the badge by when the challenge closed', async ({ page }) => {
      await page.goto('/c/WON24')
      await expect.poll(async () => (await player(page))?.badges).toEqual({ 'first-win': closesAt })
    })
  })
  test.describe('with two others in it', () => {
    test.use({
      data: {
        challenges: {
          WON23: {
            name: 'Won three', createdAt: Date.now() - 5 * HOUR, closesAt: Date.now() - HOUR,
            settings: { region: 'world', movement: 'move', rounds: 1, timeLimit: 0, speed: false, scoring: 7 }, locations: [PARIS],
            results: Object.fromEntries([['me', 'Test Player', 3000], ['luke', 'Luke Smith', 100], ['ann', 'Ann Lee', 50]].map(([id, name, score]) => [id, result(name, [{ ...far, score }])])),
          },
        },
        players: { me: { badges: { 'first-win': 1 }, wins: { OLD22: 3, OLD23: 3, OLD24: 4, OLD25: 5, OLD26: 2 } } },
      },
    })
    test('the fifth such win earns Bronze', async ({ page }) => {
      await page.goto('/c/WON23')
      await expect(toast(page)).toContainText('New badge: Wins: Bronze')
      expect((await player(page)).wins.WON23).toBe(3)
    })
  })
})

test.describe('the Badges page', () => {
  test.use({
    data: { players: { me: { streak: { count: 3, best: 5, lastDay: yesterday }, countries: { France: true, Peru: true }, right: { OLD22: 50, OLD23: 7 }, close: { OLD22: { mi100: 10, mi10: 6 }, OLD23: { mi100: 1 } }, badges: { 'spot-on': Date.parse('2026-12-20T12:00:00Z'), 'right-bronze': Date.parse('2026-12-19T12:00:00Z'), 'close-100-bronze': Date.parse('2026-12-18T12:00:00Z') } } } },
  })
  for (const [width, columns] of [[390, 1], [820, 2], [1280, 3]]) {
    test(`has ${columns} column${columns > 1 ? 's' : ''} of badges at ${width}px wide, with nothing overlapping or cut off`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/badges')
      await expect(page.getByRole('progressbar').first()).toBeVisible()
      const boxes = await page.getByRole('listitem').evaluateAll((els) => els.map((el) => {
        const { left, right, top, bottom } = el.getBoundingClientRect()
        return { left, right, top, bottom, cut: el.scrollWidth > el.clientWidth }
      }))
      expect(new Set(boxes.map((b) => Math.round(b.left))).size).toBe(columns)
      expect(boxes.some((b) => b.cut)).toBe(false)
      const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      expect(boxes.some((a, i) => boxes.some((b, j) => i < j && overlap(a, b)))).toBe(false)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    })
  }
  test('opens from Playing as, with your streak and every badge, earned or not', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Badges' }).click()
    await expect(page).toHaveURL('/badges')
    await expect(page.getByText('🔥 3 days in a row · best 5')).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: 'Spot on' })).toContainText(/Score 5,000 in a round.*Earned Dec 20/s)
    await expect(page.getByRole('listitem').filter({ hasText: 'Perfect game' })).toContainText('Score 25,000 in a 5-round challenge')
    await expect(page.getByRole('listitem')).toHaveCount(9)
    const close = page.getByRole('listitem').filter({ hasText: 'Close guesses' })
    await expect(close.getByRole('progressbar')).toHaveCount(3)
    await expect(close.getByRole('group', { name: '10 to 100 miles' })).toContainText(/Bronze.*11 of 50 to Silver.*Earned Dec 18/s)
    await expect(close.getByRole('group', { name: '1 to 10 miles' })).toContainText('6 of 10 to Bronze')
    const right = page.getByRole('listitem').filter({ hasText: 'Right guesses' })
    await expect(right).toContainText(/Right guesses: Bronze.*57 of 200 to Silver.*Earned Dec 19/s)
    await expect(right.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '57')
    await expect(page.getByRole('listitem').filter({ hasText: 'Different countries' })).toContainText('2 of 25 to Bronze')
    await expect(page.getByRole('listitem').filter({ hasText: 'Come first in a challenge with 3 or more players' })).toContainText('0 of 5 to Bronze')
    await expect(page.getByText('2 of 212 countries guessed right')).toBeVisible()
    await page.getByRole('button', { name: 'Home', exact: true }).click()
    await expect(page).toHaveURL('/')
  })
})
