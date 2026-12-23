import { expect, test, useTallFont } from '../support/game.js'

const HOUR = 3_600_000
const challenge = (name, createdBy) => ({
  name, createdBy, createdAt: Date.now() - HOUR, closesAt: Date.now() + 20 * HOUR,
  settings: { region: 'world', movement: 'move', rounds: 5, timeLimit: 300, speed: false, scoring: 7 },
  locations: Array(5).fill({ panoId: 'paris', lat: 48.85, lng: 2.35 }), results: {},
})
const open = { AAA22: challenge('Sunday game', 'luke'), BBB22: challenge('Quick one', 'me'), CCC22: challenge('Late night', 'luke') }
test.use({ data: { challenges: open, myChallenges: { me: Object.fromEntries(Object.keys(open).map((code) => [code, open[code].closesAt])) } } })

const roomToScroll = (page) => page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.querySelector('main').scrollHeight) - window.innerHeight)

for (const font of ['this computer’s font', 'a taller font, as on Windows']) test(`the whole start card shows on a laptop without scrolling, on both tabs, in ${font}`, async ({ page }) => {
  if (font.startsWith('a taller')) await useTallFont(page)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await expect(page.getByText('Late night')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create a new challenge' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Past challenges' })).toBeInViewport({ ratio: 1 })
  expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
  await page.goto('/single')
  await expect(page.getByRole('button', { name: 'Start game' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Play: Your daily' })).toBeInViewport({ ratio: 1 })
  expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
})

for (const [path, name] of [['/', "Today's dailies"], ['/single', 'Your dailies']]) {
  test(`${name} fills the whole left column on a computer`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(path)
    const daily = page.getByRole('group', { name })
    await expect(daily.getByRole('button').first()).toBeVisible()
    const last = await page.getByRole('button', { name: path === '/' ? 'Create a new challenge' : 'Start game' }).elementHandle()
    // Both measured at the same moment, and again until the lists that load in have settled.
    const edges = () => daily.evaluate((el, last) => {
      const [left, right] = [el, last].map((e) => e.getBoundingClientRect())
      return { beside: left.right < right.left, gap: Math.abs(left.bottom - right.bottom) < 2 ? 0 : left.bottom - right.bottom }
    }, last)
    await expect.poll(edges).toEqual({ beside: true, gap: 0 })
  })
}

test.describe('with more open challenges than fit', () => {
  const many = (prefix, extra) => Object.fromEntries(Array.from({ length: 9 }, (_, i) =>
    [`${prefix}${i + 2}`, { ...challenge(`${prefix} number ${i + 1}`, 'me'), ...extra }]))
  const mine = many('MNE2')
  const listed = many('LST2', { createdBy: 'luke', creatorName: 'Luke B', listed: true })
  const hid = challenge('Put away', 'me')
  const listedChallenges = Object.fromEntries(Object.keys(listed).map((code) => [code, listed[code].closesAt]))
  const hidden = { hiddenChallenges: { me: { HDN22: true } } }

  for (const [name, data] of [
    ['only your own', { challenges: mine }],
    ['your own and everyone’s', { challenges: { ...mine, ...listed }, listedChallenges }],
    ['some hidden too', { challenges: { ...mine, ...listed, HDN22: hid }, listedChallenges, ...hidden }],
  ]) test.describe(name, () => {
    test.use({ data })
    for (const tall of [false, true]) for (const [width, height] of [[1024, 700], [1280, 720], [1280, 800], [1440, 800], [1512, 794], [1512, 860], [1920, 1000]])
      test(`the card fits a ${width} by ${height} window, and the lists scroll inside it${tall ? ', in a taller font' : ''}`, async ({ page }) => {
        if (tall) await useTallFont(page)
        await page.setViewportSize({ width, height })
        await page.goto('/')
        await expect(page.getByText('MNE2 number 1')).toBeVisible()
        if (data.listedChallenges) await expect(page.getByText('LST2 number 1')).toBeVisible()
        if (data.hiddenChallenges) await expect(page.getByRole('button', { name: 'Show hidden challenges (1)' })).toBeInViewport({ ratio: 1 })
        await expect(page.getByRole('button', { name: 'Create a new challenge' })).toBeInViewport({ ratio: 1 })
        expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
        const last = page.getByRole('group', { name: 'Your open challenges' }).getByText('MNE2 number 9')
        await last.scrollIntoViewIfNeeded()
        await expect(last).toBeInViewport()
        expect(await page.evaluate(() => window.scrollY)).toBe(0)
      })
  })

  test('the card uses the width of a laptop, and keeps it on both tabs', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 800 })
    for (const path of ['/', '/single']) {
      await page.goto(path)
      await expect(page.locator('main > div')).toHaveCSS('width', '1240px')
    }
  })
})
