import { expect, test } from '../support/game.js'

const shareButton = (page) => page.getByRole('button', { name: 'Share my result' })

test('on a phone, "Share my result" hands the text to the share sheet', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.share = async (data) => { window.shared = data }
  })
  await page.goto('/c/DNE22')
  await shareButton(page).click()
  const shared = await page.evaluate(() => window.shared)
  expect(shared.text.split('\n')).toEqual([
    'luke is n00b: Finished one',
    'Tied 1st of 2 so far, 4,000 points 🏆',
    'R1 🟩 4,000 🏆',
    expect.stringMatching(/^Can you beat it\? http:\/\/localhost:\d+\/c\/DNE22$/),
  ])
  expect(shared.url).toBeUndefined() // the link is in the text, so it isn't pasted twice
})

test('without a share sheet it copies the text and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() => { delete Navigator.prototype.share; delete navigator.share })
  await page.goto('/c/DNE22')
  await shareButton(page).click()
  await expect(page.getByRole('button', { name: 'Copied!' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Tied 1st of 2 so far')
})

test('closing the share sheet without sharing is fine', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.share = async () => { throw new DOMException('Share canceled', 'AbortError') }
  })
  await page.goto('/c/DNE22')
  await shareButton(page).click()
  await expect(shareButton(page)).toBeVisible()
})

test('nothing to share on a challenge you didn\'t play', async ({ page }) => {
  await page.goto('/c/SHT22')
  await expect(page.getByText('Final standings')).toBeVisible()
  await expect(shareButton(page)).toHaveCount(0)
})
