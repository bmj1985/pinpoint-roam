import { expect, test } from '../support/game.js'

const HOUR = 3_600_000
const challenge = (name, createdBy) => ({
  name, createdBy, createdAt: Date.now() - HOUR, closesAt: Date.now() + 20 * HOUR,
  settings: { region: 'world', movement: 'move', rounds: 5, timeLimit: 300, speed: false, scoring: 7 },
  locations: Array(5).fill({ panoId: 'paris', lat: 48.85, lng: 2.35 }), results: {},
})
const open = { AAA22: challenge('Sunday game', 'luke'), BBB22: challenge('Quick one', 'me'), CCC22: challenge('Late night', 'luke') }
test.use({ data: { challenges: open, myChallenges: { me: Object.fromEntries(Object.keys(open).map((code) => [code, open[code].closesAt])) } } })

const roomToScroll = (page) => page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.querySelector('main').scrollHeight) - window.innerHeight)

test('the whole start card shows on a laptop without scrolling, on both tabs', async ({ page }) => {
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
    const last = page.getByRole('button', { name: path === '/' ? 'Create a new challenge' : 'Start game' })
    const [left, right] = [await daily.boundingBox(), await last.boundingBox()]
    expect(left.x + left.width).toBeLessThan(right.x)
    expect(Math.abs(left.y + left.height - (right.y + right.height))).toBeLessThan(2)
  })
}
