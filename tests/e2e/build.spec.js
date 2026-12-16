import { expect, test } from '@playwright/test'

/** The built game, real code throughout. Anything it asks of the outside world is blocked. */
test.beforeEach(async ({ page, baseURL }) => {
  await page.route((url) => url.origin !== baseURL, (route) => route.abort())
})

for (const [address, landsOn, tab] of [
  ['/', '/', 'Single player'],
  ['/challenge', '/challenge', 'Challenge'],
  ['/c/ABCDE', '/c/ABCDE', 'Challenge'],
  ['/?c=ABCDE', '/?c=ABCDE', 'Challenge'], // the address is tidied up once the challenge opens
  ['/play/ABCDE/2', '/', 'Single player'],
]) {
  test(`${address} opens`, async ({ page }) => {
    await page.goto(address)
    await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true')
    await expect(page).toHaveURL(landsOn)
  })
}

test('/admin opens the stats page', async ({ page }) => {
  await page.goto('/admin')
  await expect(page.locator('main')).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
})

test('country outlines are served as files, not as the game page', async ({ request }) => {
  for (const file of ['countries', 'us-states']) {
    const shapes = await (await request.get(`/geo/${file}.json`)).json()
    expect(shapes.length).toBeGreaterThan(50)
  }
})
