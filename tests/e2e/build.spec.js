import { expect, test } from '@playwright/test'

/** The built game, real code throughout. Anything it asks of the outside world is blocked. */
// The service worker has its own tests, in installApp.spec.js.
test.use({ serviceWorkers: 'block' })
test.beforeEach(async ({ page, baseURL }) => {
  await page.route((url) => url.origin !== baseURL, (route) => route.abort())
})

for (const [address, landsOn, tab] of [
  ['/', '/', 'Challenge'],
  ['/challenge', '/', 'Challenge'], // its old address
  ['/single', '/single', 'Single player'],
  ['/c/ABCDE', '/c/ABCDE', 'Challenge'],
  ['/?c=ABCDE', '/?c=ABCDE', 'Challenge'], // the address is tidied up once the challenge opens
  ['/play/ABCDE/2', '/single', 'Single player'],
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

test("Firebase, most of the download, isn't in the game's first script: it comes in a file of its own", async ({ request }) => {
  const page = await (await request.get('/')).text()
  const script = await (await request.get(page.match(/src="(\/assets\/index-[^"]+\.js)"/)[1])).text()
  expect(script).not.toContain('identitytoolkit') // Google sign-in
  expect(script).not.toContain('@firebase/') // the name every part of the library carries
  expect(script.length).toBeLessThan(320_000) // it was 427,000 with Firebase in it
  const library = script.match(/firebaseSdk-[\w-]+\.js/)?.[0]
  expect(library).toBeTruthy()
  const firebase = await (await request.get(`/assets/${library}`)).text()
  expect(firebase).toContain('identitytoolkit')
})

test('the start screen shows first, and Firebase is fetched straight after', async ({ page }) => {
  const scripts = []
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(new URL(r.url()).pathname))
  await page.goto('/single')
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible()
  await expect.poll(() => scripts.some((s) => /firebaseSdk-/.test(s))).toBe(true)
  expect(scripts[0]).toMatch(/^\/assets\/index-/)
})

