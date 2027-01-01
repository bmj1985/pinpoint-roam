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
  expect(script.length).toBeLessThan(240_000) // about 230,000 now, and it was 427,000 with Firebase in it, and 310,000 with every screen
  const library = script.match(/firebaseSdk-[\w-]+\.js/)?.[0]
  expect(library).toBeTruthy()
  const firebase = await (await request.get(`/assets/${library}`)).text()
  expect(firebase).toContain('identitytoolkit')
})

test('the other screens and the landmarks come in downloads of their own', async ({ request }) => {
  const page = await (await request.get('/')).text()
  const script = await (await request.get(page.match(/src="(\/assets\/index-[^"]+\.js)"/)[1])).text()
  expect(script).not.toContain('Eiffel Tower')
  expect(script).not.toContain('Delete my data')
  const screens = await (await request.get(`/assets/${script.match(/screens-[\w-]+\.js/)[0]}`)).text()
  expect(screens).toContain('Delete my data')
})

test('the chart library is only fetched once "How scoring works" is opened', async ({ page }) => {
  const scripts = []
  page.on('response', async (r) => r.url().endsWith('.js') && scripts.push({ url: r.url(), text: await r.text() }))
  const charts = () => scripts.filter((s) => s.url.includes('ScoringChart') || s.text.includes('zrender'))
  const screens = page.waitForResponse(/\/assets\/screens-/)
  await page.goto('/single')
  await screens
  await page.waitForLoadState('networkidle')
  expect(charts()).toEqual([])
  await page.getByRole('button', { name: 'How scoring works' }).click()
  await expect(page.getByRole('img', { name: /^Chart of points/ }).filter({ visible: true })).toBeVisible()
  await expect.poll(() => charts().length).toBeGreaterThan(0) // a script is listed once its text has been read
})

test('the other screens are fetched before anyone asks for one', async ({ page }) => {
  const fetched = page.waitForRequest(/\/assets\/screens-/)
  await page.goto('/')
  await fetched
})

test("the outlines' address has their version in it", async ({ page }) => {
  const outlines = page.waitForRequest(/\/geo\/countries\.json/)
  await page.goto('/single')
  expect((await outlines).url()).toMatch(/\?v=[0-9a-f]{10}$/)
})

test('the start screen shows first, and Firebase is fetched straight after', async ({ page }) => {
  const scripts = []
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(new URL(r.url()).pathname))
  await page.goto('/single')
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible()
  await expect.poll(() => scripts.some((s) => /firebaseSdk-/.test(s))).toBe(true)
  expect(scripts[0]).toMatch(/^\/assets\/index-/)
})

