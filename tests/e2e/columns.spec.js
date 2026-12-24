import { expect, expectFits, test } from '../support/game.js'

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

test('Past challenges has three columns on a laptop, read across, and one on a phone', async ({ page }) => {
  await page.setViewportSize(LAPTOP)
  await page.goto('/past')
  await page.getByRole('button', { name: 'My challenges' }).click()
  const rows = page.getByRole('listitem')
  await expect(rows).toHaveCount(9)
  expect(await columns(rows)).toBe(3)
  const [first, second] = await boxes(rows)
  expect([await rows.first().innerText(), second.top]).toEqual([expect.stringContaining('Past game 1'), first.top])
  expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
  await page.setViewportSize(PHONE)
  expect(await columns(rows)).toBe(1)
  await expectFits(page)
})

test('a long All-time board has two columns on a laptop, and one on a phone', async ({ page }) => {
  await page.setViewportSize(LAPTOP)
  await page.goto('/past')
  await page.getByRole('tab', { name: 'All-time' }).click()
  await page.getByRole('button', { name: 'My challenges' }).click()
  await expect(page.getByRole('row')).toHaveCount(12)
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
  const last = page.getByRole('listitem').last()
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
