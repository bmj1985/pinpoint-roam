import { expect, expectFits, test } from '../support/game.js'

const day = (ago) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now() - ago * 86_400_000)
const section = (page, name) => page.locator('section', { has: page.getByRole('heading', { name, level: 2, exact: true }) })

test.use({ data: {
  stats: { limit: { day: day(0), loads: 300, used: 251, month: 1446 }, daily: {
    [day(0)]: { visits: 12, games: 3, finished: 2, maps: 240, viewers: 5, 'region-world': 3, 'limit-300': 3, 'length-3': 3, 'movement-move-speed': 3, 'rounds-move-speed': 4, 'points-move-speed': 8000, 'tz-America|Denver': 3 },
    [day(20)]: { visits: 1000 },
  } },
  singlePlayer: { ana: { g1: { name: 'Ana Lee', startedAt: Date.now() - 1000, region: 'world', movement: 'move', rounds: 3, timeLimit: 0, speed: false, played: 2, points: 5000 } } },
  challenges: { DEV22: {
    name: 'Devices', createdAt: Date.now() - 1000, closesAt: Date.now() - 500, settings: { rounds: 2, region: 'world', movement: 'move', timeLimit: 0 }, locations: [],
    results: {
      ana: { name: 'Ana Lee', device: 'phone', startedAt: Date.now() - 1000, total: 5000, rounds: [{ score: 2000 }, { score: 3000 }] },
      bo: { name: 'Bo Kim', device: 'phone', startedAt: Date.now() - 1000, total: 1000, rounds: [{ score: 1000 }] },
      cy: { name: 'Cy Ng', device: 'wide', startedAt: Date.now() - 1000, total: 4000, rounds: [{ score: 4000 }] },
    },
  } },
} })

// An honest game, one with a raised score, and one that left before a perfect guess.
const PLACE = { panoId: 'P', lat: 40, lng: -83 }
const perfect = { ...PLACE, distanceKm: 0, score: 5000 }
const suspects = {
  challenges: { CHT22: {
    name: 'Tuesday', createdAt: Date.now() - 1000, closesAt: Date.now() - 500, locations: [PLACE],
    settings: { rounds: 1, region: 'world', movement: 'move', timeLimit: 300, speed: false, scoring: 7 },
    results: {
      ana: { name: 'Ana Lee', startedAt: Date.now() - 1000, total: 5000, rounds: [perfect] },
      bo: { name: 'Bo Kim', startedAt: Date.now() - 1000, total: 9000, rounds: [perfect] },
      cy: { name: 'Cy Ng', startedAt: Date.now() - 1000, total: 5000, rounds: [perfect] },
    },
  } },
  checks: { CHT22: { cy: { 0: { startedAt: 1000, guessedAt: 91_000, away: 1, awaySeconds: 48 } } } },
}

test.describe('worth a look', () => {
  test.use({ as: 'admin', data: suspects })
  test('lists who, where and why, for the owner only', async ({ page }) => {
    await page.goto('/admin')
    const look = section(page, 'Worth a look')
    await expect(look).toContainText('hints, not proof')
    await expect(look.getByRole('listitem').filter({ hasText: 'Bo Kim' })).toContainText('Tuesday')
    await expect(look.getByText('The total is 9,000, but the rounds add up to 5,000.')).toBeVisible()
    await expect(look.getByText('Round 1: away 48 seconds, then guessed 0 ft off.')).toBeVisible()
    await expect(look).not.toContainText('Ana Lee')
    await page.setViewportSize({ width: 390, height: 844 })
    await expectFits(page)
  })
})

test.describe('time away', () => {
  const round = (away, awaySeconds) => ({ startedAt: Date.now() - 100_000, guessedAt: Date.now() - 10_000, away, awaySeconds })
  const [far, stayed] = [{ lat: -40, lng: 100, score: 0 }, perfect]
  const { CHT22 } = suspects.challenges
  test.use({ as: 'admin', data: {
    challenges: { CHT22: { ...CHT22, results: { ...CHT22.results, bo: { ...CHT22.results.bo, total: 0, rounds: [far] }, ana: { ...CHT22.results.ana, rounds: [stayed] } } } },
    checks: { CHT22: { ana: { 0: round(0, 0) }, bo: { 0: round(2, 7) }, cy: { 0: round(1, 185) } } },
  } })
  test('lists every round, a short time and a far guess too', async ({ page }) => {
    await page.goto('/admin')
    const away = section(page, 'Time away from the game')
    await expect(away.locator('summary')).toHaveText([/Cy Ng · 3m 05s away.*left 1 time, in 1 of 1 round/, /Bo Kim · 7s away.*left 2 times, in 1 of 1 round/])
    await away.getByText('Bo Kim').click()
    await expect(away.getByRole('list', { name: "Bo Kim's time away" })).toContainText(/7s away, left 2 times · round took 1m 30s\s+· .* mi off, 0 points/)
    await expect(away).not.toContainText('Ana Lee')
    await expect(section(page, 'Worth a look')).not.toContainText('Bo Kim')
    await page.setViewportSize({ width: 390, height: 844 })
    await expectFits(page)
    if (process.env.SHOT) await away.screenshot({ path: process.env.SHOT })
  })
})

for (const [when, words, month] of [
  ['2026-12-21T06:54:00Z', '4,347 under an even pace (5,793 by now)', 1446],
  ['2026-12-21T06:54:00Z', '207 over an even pace (5,793 by now)', 6000],
  ['2026-12-21T06:54:00Z', 'Right on an even pace (5,793 by now)', 5793],
]) {
  test.describe(`${month} loads this month`, () => {
    test.use({ as: 'admin', data: { stats: { limit: { day: '2026-12-20', loads: 654, used: 301, month }, daily: { '2026-12-20': { maps: 95, viewers: 40 } } } } })
    test(`is "${words}"`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(when))
      await page.goto('/admin')
      await expect(section(page, 'Google usage').getByText(words)).toBeVisible()
      await page.setViewportSize({ width: 390, height: 844 })
      await expectFits(page)
    })
  })
}

test.describe('anyone else', () => {
  test('is refused, and sees their account ID', async ({ page }) => {
    await page.goto('/admin')
    await expect(page.getByText("This Google account can't see the stats.")).toBeVisible()
    await expect(page.getByText('Account ID: me')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Activity' })).toHaveCount(0)
  })
})

test.describe('signed out', () => {
  test.use({ as: 'signed-out' })
  test('is asked to sign in, and can go back to the game', async ({ page }) => {
    await page.goto('/admin')
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to the game' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('tab', { name: 'Challenge' })).toHaveAttribute('aria-selected', 'true')
  })
})

test.describe('the owner', () => {
  test.use({ as: 'admin' })
  test('sees the totals, the open challenges and the players', async ({ page }) => {
    await page.goto('/admin')
    const activity = section(page, 'Activity')
    await expect(activity).toContainText('3 single, ')
    await expect(activity.getByRole('row', { name: /Move around Speed counts/ })).toHaveText(/4\s*2,000/)
    const challenges = section(page, 'Challenges')
    await expect(challenges.getByRole('listitem')).toHaveCount(3)
    await expect(challenges.getByRole('listitem').first()).toContainText('DNE22')
    await expect(challenges.getByRole('listitem').first()).toContainText('Finished one')
    await expect(challenges.getByText('SHT22')).toHaveCount(0)
    await expect(section(page, 'Players')).toContainText('Ana Lee')
    await expect(section(page, 'Where games come from')).toContainText('America / Denver')
    const devices = section(page, 'Phone or computer')
    await expect(devices.getByRole('listitem', { name: '67% of games' })).toHaveText(/Phone\s*2/)
    await expect(devices.getByRole('listitem', { name: '33% of games' })).toHaveText(/Desktop or tablet\s*1/)
    await expect(devices.locator('figure', { hasText: 'Games per day by device' })).toBeVisible()
    const phoneScores = devices.getByRole('table', { name: 'Phone' })
    await expect(phoneScores.getByRole('row', { name: /Player 1 / })).toContainText('2,500')
    await expect(devices.getByRole('table', { name: 'Desktop or tablet' }).getByRole('row', { name: /Player \d/ })).toContainText('4,000')
    await expect(devices).not.toContainText(/Ana Lee|Bo Kim|Cy Ng/)
    await expect(section(page, 'Settings used')).toContainText('5 minutes')
    await expect(page.getByRole('meter', { name: "Loads today (Google's limit)" })).toHaveAttribute('aria-valuenow', '251')
    const month = page.getByRole('meter', { name: 'Loads this month' })
    await expect(month).toHaveAttribute('aria-valuenow', '1446')
    await expect(section(page, 'Google usage')).toContainText('Live site 245 · Development 6')
    await expect(section(page, 'Google usage')).toContainText('Live site 245 · Development 1,201')
    // The page's own clock decides which side of the pace 1,446 is on.
    await expect(section(page, 'Google usage')).toContainText(/[\d,]+ (under|over) an even pace \([\d,]+ by now\)/)
    await expect(month).toHaveAttribute('aria-valuemax', '9000')
    await expect(page.getByText("The two totals are Google's own count")).toBeVisible()
    await expect(page.getByText('⚠ Getting close')).toBeVisible()
  })
  test('can change the span, hover a chart and sign out', async ({ page }) => {
    await page.goto('/admin')
    const visits = section(page, 'Activity').locator('dl > div', { hasText: 'Visits' })
    await expect(visits).toContainText('1,012')
    await page.locator('header').getByRole('button', { name: '7 days' }).click()
    await expect(visits).toContainText('12')
    await expect(visits).not.toContainText('1,012')
    const chart = page.locator('figure', { hasText: 'Map loads per day' })
    await chart.getByRole('img').last().hover()
    await expect(chart.locator('p', { hasText: '240 Map loads' })).toBeVisible()
    await chart.getByText('Show as a table').click()
    await expect(chart.getByRole('row')).toHaveCount(8)
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByText("Only the game's owner can see this page.")).toBeVisible()
  })
  test.describe('players per day', () => {
    const own = (rounds) => ({ day: day(0), startedAt: Date.now() - 1000, total: 1, rounds })
    test.use({ data: {
      singlePlayer: { ana: { g1: { name: 'Ana Lee', startedAt: Date.now() - 1000, movement: 'move', timeLimit: 0, speed: false, played: 2, points: 5000 } } },
      soloResults: { ana: { A: own([{ score: 1 }]) }, dee: { A: own([{ score: 1 }]) }, eli: { A: own() } },
    } })
    const chart = (page) => section(page, 'Activity').locator('figure', { hasText: 'Players per day' })
    test('counts each player once, and follows the span', async ({ page }) => {
      await page.goto('/admin')
      await expect(chart(page).getByRole('img')).toHaveCount(30)
      await expect(chart(page).getByRole('img').last()).toHaveAttribute('aria-label', /: 2 players$/)
      await expect(section(page, 'Activity')).toContainText('counted once per day')
      await page.locator('header').getByRole('button', { name: '7 days' }).click()
      await expect(chart(page).getByRole('img')).toHaveCount(7)
    })
    test('the page still works where "Your daily" can\'t be read', async ({ page }) => {
      await page.addInitScript(() => sessionStorage.setItem('test:refuse-solo', 'yes'))
      await page.goto('/admin')
      await expect(chart(page).getByRole('img').last()).toHaveAttribute('aria-label', /: 1 players$/)
    })
  })
  test.describe('where rounds take place', () => {
    const OHIO = { panoId: 'O', lat: 40, lng: -83 }
    const game = (closesAt, results) => ({ name: 'Trip', createdAt: Date.now() - 1000, closesAt, locations: [OHIO, { panoId: 'M', lat: 40.4, lng: -3.7 }], settings: { rounds: 2, region: 'world', movement: 'move', timeLimit: 0 }, results })
    const one = (score) => ({ name: 'Ana Lee', startedAt: Date.now() - 1000, total: score, rounds: [{ score }] })
    test.use({ data: {
      stats: { daily: { [day(0)]: { 'pick-world-none-Peru': 4 }, [day(20)]: { 'pick-asia-move-Japan': 1 } } },
      challenges: {
        CSD22: game(Date.now() - 500, { ana: one(3000), bo: one(2000) }),
        PN222: game(Date.now() + 3_600_000, { ana: { ...one(100), rounds: [{ score: 100 }, { score: 100 }] } }),
      },
      soloResults: { ana: { SD222: { day: day(3), startedAt: Date.now(), total: 4000, rounds: [{ score: 4000 }] } } },
      soloDaily: { SD222: { opensAt: Date.now() - 72 * 3_600_000, locations: [OHIO] } },
    } })
    test('adds up the countries, without open games, and follows the span', async ({ page }) => {
      await page.goto('/admin')
      const places = section(page, 'Where rounds take place')
      const row = (name) => places.getByRole('table', { name: 'By country' }).getByRole('row', { name })
      await expect(row('Peru')).toHaveText(/Peru\s*4\s*4\s*–/)
      await expect(row('Japan')).toBeVisible()
      await expect(row('United States of America')).toHaveText(/America\s*4\s*6\s*3,500/) // with three plays at 4,000 that every test starts with
      await expect(places).not.toContainText('Spain')
      await expect(places.getByRole('row', { name: /^No move/ })).toContainText('1 of ')
      await page.locator('header').getByRole('button', { name: '7 days' }).click()
      await expect(row('Peru')).toBeVisible()
      await expect(row('Japan')).toHaveCount(0)
      await page.setViewportSize({ width: 390, height: 844 })
      await expectFits(page)
    })
  })
  test('can use it on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/admin')
    await expect(section(page, 'Google usage')).toBeVisible()
    await expectFits(page)
  })
})
