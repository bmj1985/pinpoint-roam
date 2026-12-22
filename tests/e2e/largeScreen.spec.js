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
  await expect(page.getByRole('button', { name: 'Play your daily' })).toBeInViewport({ ratio: 1 })
  expect(await roomToScroll(page)).toBeLessThanOrEqual(0)
})

for (const [path, name] of [['/', "Today's daily"], ['/single', 'Your daily']]) {
  test(`${name} fills the whole left column on a computer`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(path)
    const daily = page.getByRole('group', { name })
    await expect(daily.getByRole('button')).toBeVisible()
    const last = await page.getByRole('button', { name: path === '/' ? 'Create a new challenge' : 'Start game' }).elementHandle()
    // Both measured at the same moment, and again until the lists that load in have settled.
    const edges = () => daily.evaluate((el, last) => {
      const [left, right] = [el, last].map((e) => e.getBoundingClientRect())
      return { beside: left.right < right.left, gap: Math.abs(left.bottom - right.bottom) < 2 ? 0 : left.bottom - right.bottom }
    }, last)
    await expect.poll(edges).toEqual({ beside: true, gap: 0 })
  })
}
