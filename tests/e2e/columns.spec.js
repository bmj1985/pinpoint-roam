import { expect, expectFits, test } from '../support/game.js'
import { boardCloses, dailyCode, dailyName, FIRST_DAILY, longDate, nextDay, TRACK_IDS, TRACKS } from '../../src/lib/daily.js'

// The wider cards and columns that save computers scrolling, and phones keeping one column.
const HOUR = 3_600_000
const now = Date.now()
const PLACE = { panoId: '40,-83', lat: 40, lng: -83 }
const settings = { region: 'usa', movement: 'none', rounds: 1, timeLimit: 0, speed: false, scoring: 7 }
const player = (i) => ({ name: i ? `Player ${String.fromCharCode(64 + i)}` : 'Test Player', startedAt: 1, finishedAt: 2, total: 4900 - 100 * i, rounds: [{ lat: 41, lng: -84, distanceKm: 10 * i, score: 4900 - 100 * i }] })
const players = (from, to) => Object.fromEntries(Array.from({ length: to - from }, (_, i) => [from + i ? `p${from + i}` : 'me', player(from + i)]))
const challenge = (name, results, closesIn) => ({ name, createdBy: 'luke', closesAt: now + closesIn * HOUR, settings, locations: [PLACE], results })
const past = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`PST2${i + 2}`, challenge(`Past game ${i + 1}`, players(0, 12), -i - 1)]))
const LAPTOP = { width: 1512, height: 794 }
const PHONE = { width: 390, height: 844 }

test.use({ data: {
  challenges: { ...past, BRD22: challenge('Big board', players(0, 16), 5), TEN22: challenge('Ten', players(0, 10), 5), JYN22: challenge('Join in', players(1, 16), 5) },
  myChallenges: { me: Object.fromEntries(Object.entries(past).map(([code, c]) => [code, c.closesAt])) },
} })

const boxes = (locator) => locator.evaluateAll((all) => all.map((e) => e.getBoundingClientRect().toJSON()))
/** How many columns some boxes are in. */
const columns = async (locator) => new Set((await boxes(locator)).map((b) => Math.round(b.left))).size
const roomToScroll = (page) => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)

/** The most room below any box before the next one in its column. */
const largestGap = async (locator) => {
  const all = await boxes(locator)
  return Math.max(...all.map((b) => Math.min(...all.filter((o) => Math.abs(o.left - b.left) < 2 && o.top > b.top).map((o) => o.top - b.bottom).concat(Infinity))).filter(Number.isFinite))
}

test('Past challenges has three columns without gaps on a laptop, read down, and one on a phone', async ({ page }) => {
  await page.setViewportSize(LAPTOP)
  await page.goto('/past')
  await page.getByRole('button', { name: 'My challenges' }).click()
  const rows = page.getByRole('listitem')
  await expect(rows).toHaveCount(9)
  expect(await columns(rows)).toBe(3)
  const [first, second] = await boxes(rows)
  expect([await rows.first().innerText(), second.left]).toEqual([expect.stringContaining('Past game 1'), first.left])
  expect(await largestGap(rows)).toBeLessThan(2)
  expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
  await page.setViewportSize(PHONE)
  await expect.poll(() => columns(rows)).toBe(1)
  await expectFits(page)
})

test.describe('with dailies and more than one page of challenges', () => {
  const today = nextDay(nextDay(FIRST_DAILY))
  const at = boardCloses(nextDay(FIRST_DAILY)) + HOUR
  const many = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`MNY${'ABC'[i >> 3]}${2 + (i % 8)}`,
    { ...challenge(i % 3 ? `Game ${i + 1}` : `Game ${i + 1} with a name so long that it takes two lines`, players(0, 3), 0), closesAt: at - (i + 2) * HOUR }]))
  const dailies = Object.fromEntries([FIRST_DAILY, nextDay(FIRST_DAILY)].map((day) => [dailyCode(day), { ...challenge(dailyName(day), players(0, 3), 0), daily: day, closesAt: boardCloses(day) }]))
  test.use({ data: { challenges: { ...many, ...dailies }, myChallenges: { me: Object.fromEntries(Object.entries(many).map(([code, c]) => [code, c.closesAt])) } } })
  test('dailies have their own column, and Show more leaves the rest in place', async ({ page }) => {
    expect(boardCloses(today)).toBeGreaterThan(at)
    await page.clock.install({ time: at })
    await page.clock.resume()
    await page.setViewportSize(LAPTOP)
    await page.goto('/past')
    const [left, right] = ['Dailies', 'Your challenges'].map((name) => page.getByRole('region', { name }).getByRole('listitem'))
    await expect(page.getByRole('listitem')).toHaveCount(20)
    expect([await columns(left), await columns(right)]).toEqual([1, 2])
    expect(await largestGap(right)).toBeLessThan(2)
    const before = await boxes(right)
    await page.getByRole('button', { name: 'Show more' }).click()
    await expect(page.getByRole('listitem')).toHaveCount(26)
    const after = await boxes(right)
    // Each is where it was (from the first, as the click scrolls), though later ones in the left column now come before the right one's.
    for (const b of before) expect(after.some((n) => Math.abs(n.left - b.left) < 1 && Math.abs(n.top - after[0].top - (b.top - before[0].top)) < 1)).toBe(true)
    expect(await largestGap(right)).toBeLessThan(2)
  })
})

test('a long All-time board has two columns on a laptop, and one on a phone', async ({ page }) => {
  await page.setViewportSize(LAPTOP)
  await page.goto('/past')
  await page.getByRole('tab', { name: 'All-time' }).click()
  await page.getByRole('button', { name: 'My challenges' }).click()
  // 12 players, you among the top 10: nobody else shows.
  await expect(page.getByRole('row')).toHaveCount(10)
  await expect(page.getByText("You're tied for 1st: 11 games to be ranked")).toBeVisible()
  expect(await columns(page.getByRole('row'))).toBe(2)
  expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
  await page.setViewportSize(PHONE)
  expect(await columns(page.getByRole('row'))).toBe(1)
})

test('a long leaderboard has two columns on a laptop, on its half of the map, and one on a small one', async ({ page }) => {
  await page.setViewportSize(LAPTOP)
  await page.goto('/c/BRD22')
  const rows = page.getByRole('row')
  await expect(rows).toHaveCount(16)
  const card = page.locator('section', { has: page.getByRole('row') })
  for (const tab of ['Final', 'R1']) {
    await page.getByRole('tab', { name: tab, exact: true }).click()
    expect(await columns(rows), tab).toBe(2)
    const at = await card.boundingBox()
    expect(at.x + at.width, tab).toBeLessThan(LAPTOP.width / 2)
    expect(await card.evaluate((e) => e.scrollHeight - e.clientHeight), tab).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect.poll(() => columns(rows)).toBe(1)
})

test.describe('a round where some lost points to penalties', () => {
  const results = players(0, 14)
  for (const id of ['p2', 'p3', 'p5']) Object.assign(results[id].rounds[0], { distanceScore: results[id].total + 200, countryPenalty: 200 })
  test.use({ data: { challenges: { PNL22: { ...challenge('Penalties', results, 5), settings: { ...settings, region: 'world', scoring: 5 } } } } })
  test('has both columns of its leaderboard in line, with room after the places', async ({ page }) => {
    await page.setViewportSize(LAPTOP)
    await page.goto('/c/PNL22')
    await page.getByRole('tab', { name: 'R1', exact: true }).click()
    await expect(page.getByRole('row').getByText('−200').first()).toBeVisible()
    const rows = await boxes(page.getByRole('row'))
    expect(rows.slice(0, 7).map((b) => b.top)).toEqual(rows.slice(7).map((b) => b.top))
    const room = await page.getByRole('row').evaluateAll((all) => all.map((row) => {
      const place = document.createRange()
      place.selectNodeContents(row.cells[0])
      return row.querySelector('[data-testid=dot]').getBoundingClientRect().left - place.getBoundingClientRect().right
    }))
    expect(Math.min(...room)).toBeGreaterThanOrEqual(4)
  })
})

test('ten on the leaderboard keep one column', async ({ page }) => {
  await page.setViewportSize(LAPTOP)
  await page.goto('/c/TEN22')
  await expect(page.getByRole('row')).toHaveCount(10)
  expect(await columns(page.getByRole('row'))).toBe(1)
})

test('many players show beside the Start button on a laptop, and above it on a phone', async ({ page }) => {
  await page.setViewportSize(LAPTOP)
  await page.goto('/c/JYN22')
  const start = page.getByRole('button', { name: 'Start', exact: true })
  const last = page.getByText("Who's playing").locator('..').getByRole('listitem').last()
  await expect(last).toBeVisible()
  await page.getByText('Share this challenge').click()
  expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
  const [button, name] = [await start.boundingBox(), await last.boundingBox()]
  expect(button.x + button.width).toBeLessThan(name.x)
  await page.setViewportSize(PHONE)
  expect((await last.boundingBox()).y).toBeLessThan((await start.boundingBox()).y)
  await expectFits(page)
})

test('the scoring guide of a challenge shows in two columns on a laptop', async ({ page }) => {
  await page.setViewportSize(LAPTOP)
  await page.goto('/c/JYN22')
  await expect(page.getByRole('heading', { name: 'Join in' })).toBeVisible() // Home shows first, with a guide of its own
  await page.getByRole('button', { name: 'How scoring works' }).click()
  const guide = page.getByRole('dialog', { name: 'How scoring works' })
  const [left, right] = [await guide.getByRole('heading', { name: /Distance/ }).boundingBox(), await guide.getByRole('heading', { name: /The formula/ }).boundingBox()]
  expect(left.x + 400).toBeLessThan(right.x)
  await expect(guide.getByText('Borders:')).toBeInViewport({ ratio: 1 })
})

test('the new challenge form shows whole on a laptop', async ({ page }) => {
  await page.setViewportSize(LAPTOP)
  await page.goto('/')
  await page.getByRole('button', { name: 'Create a new challenge' }).click()
  const form = page.getByRole('group', { name: 'New challenge settings' })
  await expect(form).toBeInViewport({ ratio: 0.99 })
  expect((await form.boundingBox()).height).toBeLessThan(350)
})

test.describe('with every kind of daily', () => {
  const days = [TRACKS.hare.first, nextDay(TRACKS.hare.first)]
  const all = Object.fromEntries(days.flatMap((day) => TRACK_IDS.map((track) => [dailyCode(day, track), { ...challenge(dailyName(day, track), players(0, 3), 0), daily: day, closesAt: boardCloses(day) }])))
  test.use({ data: { challenges: all, myChallenges: { me: {} } } })
  test('dailies are under a heading for each date, side by side on a laptop and one below the other on a phone', async ({ page }) => {
    await page.clock.install({ time: boardCloses(days[1]) + HOUR })
    await page.clock.resume()
    await page.setViewportSize(LAPTOP)
    await page.goto('/past')
    await page.getByRole('button', { name: 'Daily', exact: true }).click()
    const headings = [longDate(days[1]), longDate(days[0])]
    const inOrder = async () => {
      await expect(page.getByRole('heading', { level: 3 })).toHaveText(headings)
      await expect(page.getByRole('listitem')).toHaveText([1, 2].flatMap(() => TRACK_IDS.map((id) => new RegExp(`^\\s*${TRACKS[id].name}(?! ·)`))))
    }
    await inOrder()
    expect(await columns(page.getByRole('listitem'))).toBe(3)
    await page.setViewportSize(PHONE)
    await inOrder()
    await expect.poll(() => columns(page.getByRole('listitem'))).toBe(1) // once the page has taken its new size
    await expectFits(page)
  })
})

test.describe('with only Tortoise finished on a date', () => {
  const day = TRACKS.tortoise.first
  const code = dailyCode(day, 'tortoise')
  test.use({ data: { challenges: { [code]: { ...challenge(dailyName(day, 'tortoise'), players(0, 3), 0), daily: day, closesAt: boardCloses(day) } }, myChallenges: { me: {} } } })
  test('it starts at the left, under its date', async ({ page }) => {
    await page.clock.install({ time: boardCloses(day) + HOUR })
    await page.clock.resume()
    await page.setViewportSize(LAPTOP)
    await page.goto('/past')
    await page.getByRole('button', { name: 'Daily', exact: true }).click()
    const row = page.getByRole('listitem')
    await expect(row).toContainText('Tortoise')
    expect((await row.boundingBox()).x).toBe((await page.getByRole('heading', { name: longDate(day) }).boundingBox()).x)
  })
})

test.describe('with more than one page of dailies', () => {
  const days = Array.from({ length: 8 }, () => TRACKS.hare.first)
  days.forEach((_, i) => i && (days[i] = nextDay(days[i - 1])))
  const all = Object.fromEntries(days.flatMap((day) => TRACK_IDS.map((track) => [dailyCode(day, track), { ...challenge(dailyName(day, track), players(0, 3), 0), daily: day, closesAt: boardCloses(day) }])))
  test.use({ data: { challenges: all, myChallenges: { me: {} } } })
  test('the last date shown has all three of its games, and Show more starts with the next date', async ({ page }) => {
    await page.clock.install({ time: boardCloses(days.at(-1)) + HOUR })
    await page.clock.resume()
    await page.setViewportSize(LAPTOP)
    await page.goto('/past')
    await expect(page.getByRole('listitem')).toHaveCount(21)
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(7)
    await page.getByRole('button', { name: 'Show more' }).click()
    await expect(page.getByRole('listitem')).toHaveCount(24)
    const headings = await page.getByRole('heading', { level: 3 }).allInnerTexts()
    expect(headings.sort()).toEqual(days.map(longDate).sort())
  })
})

test.describe('the owner', () => {
  test.use({ as: 'admin' })
  test('sees the stats in two columns on a laptop', async ({ page }) => {
    await page.setViewportSize(LAPTOP)
    await page.goto('/admin')
    const [left, right] = ['Activity', 'Challenges'].map((name) => page.locator('section', { has: page.getByRole('heading', { name, level: 2, exact: true }) }))
    await expect(left).toBeVisible()
    const [a, b] = [await left.boundingBox(), await right.boundingBox()]
    expect(a.x + a.width).toBeLessThan(b.x)
    await page.setViewportSize(PHONE)
    await expectFits(page)
  })
})
