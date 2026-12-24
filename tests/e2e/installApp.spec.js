import { rmSync, writeFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

/**
 * The built game as an app on a phone's home screen. Runs with its service
 * worker, unlike build.spec.js, so outside requests are blocked for the whole
 * browser: the worker's own requests don't pass through page.route.
 */
test.use({ serviceWorkers: 'allow' })
test.beforeEach(async ({ context, baseURL }) => {
  await context.route((url) => url.origin !== baseURL, (route) => route.abort())
})

/** Opens the game and waits until its service worker looks after the page. */
async function openApp(page, address = '/') {
  await page.goto(address)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }))
  })
}

/** A PNG's width and height, from its first bytes. */
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)]

test('the manifest opens the game full screen, with icons that exist at the sizes they claim', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = await (await request.get(href)).json()
  expect(manifest).toMatchObject({ name: 'luke is n00b', short_name: 'luke is n00b', id: '/', start_url: '/', scope: '/', display: 'standalone' })
  expect(manifest.icons.filter((i) => i.purpose !== 'maskable').map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
  expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true)
  for (const icon of manifest.icons) {
    const file = await request.get(icon.src)
    expect(file.headers()['content-type']).toBe('image/png')
    expect(size(await file.body()).join('x')).toBe(icon.sizes)
  }
})

test('Chrome finds nothing that stops it being installed', async ({ page, context }) => {
  await openApp(page)
  const chrome = await context.newCDPSession(page)
  const { installabilityErrors } = await chrome.send('Page.getInstallabilityErrors')
  // Playwright's windows are private ones, where Chrome never installs anything.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([])
})

test('iPhones get their own icon, 180 pixels with no see-through parts', async ({ page, request }) => {
  await page.goto('/')
  const png = await (await request.get(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'))).body()
  expect(size(png)).toEqual([180, 180])
  const seeThrough = await page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: 180, height: 180 })
    const pen = canvas.getContext('2d')
    pen.drawImage(image, 0, 0)
    return pen.getImageData(0, 0, 180, 180).data.some((value, i) => i % 4 === 3 && value < 255)
  }, png.toString('base64'))
  expect(seeThrough).toBe(false) // iPhones paint those black
})

test('the service worker keeps only the offline page, never the game', async ({ page }) => {
  await openApp(page)
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Challenge' })).toBeVisible()
  const kept = await page.evaluate(async () => {
    const requests = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()))
    return requests.flat().map((r) => new URL(r.url).pathname)
  })
  expect(kept).toEqual(['/offline.html'])
})

test('a new version shows on the very next visit', async ({ page }) => {
  // A real file on the server, because page.route doesn't see what a service worker preloads.
  const file = 'node_modules/.e2e-build/version-test.html'
  const publish = (version) => writeFileSync(file, `<!doctype html><title>test</title><h1>${version}</h1>`)
  await openApp(page)
  try {
    publish('The old version')
    await page.goto('/version-test.html')
    await expect(page.getByRole('heading', { name: 'The old version' })).toBeVisible()
    publish('The brand new version')
    await page.goto('/version-test.html')
    await expect(page.getByRole('heading', { name: 'The brand new version' })).toBeVisible()
  } finally {
    rmSync(file, { force: true })
  }
})

test('with no internet it says so, and opens the same page once back online', async ({ page, context }) => {
  await openApp(page, '/single')
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible()
  await expect(page).toHaveURL('/single')
  await context.setOffline(false)
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible()
})

test("Google sign-in's own pages are left alone", async ({ page, context }) => {
  await openApp(page)
  await context.setOffline(true)
  await expect(page.goto('/__/auth/handler')).rejects.toThrow(/ERR_INTERNET_DISCONNECTED/)
})

test.describe('left open while a new version comes out', () => {
  /** Puts the app in the background for a while, as switching to another app does. */
  const away = async (page, minutes) => {
    const show = (state) => page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
    await show('hidden')
    await page.clock.fastForward(minutes * 60_000)
    await show('visible')
  }
  /** Makes the server's page name a different script, as a deploy does, but still run this one. */
  const deploy = (context) => context.route('**/?new-version-check', async (route) => {
    const page = await route.fetch()
    const headers = { ...page.headers(), date: new Date().toUTCString(), 'last-modified': new Date(Date.now() - 3_600_000).toUTCString() }
    await route.fulfill({ response: page, headers, body: (await page.text()).replace(/\/assets\/index-[\w-]+\.js/, '/assets/index-NEWER.js') })
  })
  const loadedAgain = (page) => page.evaluate(() => !window.stillHere)

  test.beforeEach(async ({ page }) => {
    await page.clock.install()
    await openApp(page, '/single')
    await page.evaluate(() => (window.stillHere = true))
  })

  test('it loads the new one when you come back to the menu', async ({ page, context }) => {
    await deploy(context)
    await away(page, 30)
    await expect.poll(() => loadedAgain(page).catch(() => false)).toBe(true) // asked mid-reload, it fails: ask again
    await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible()
  })

  test('starting a game loads the new one first, with the choices kept, and then it starts', async ({ page, context }) => {
    await deploy(context)
    await page.getByRole('combobox', { name: 'Rounds' }).selectOption('10')
    await page.getByRole('button', { name: 'Start game' }).click()
    await expect(page.getByText('The game just updated to a new version')).toBeVisible()
    expect(await loadedAgain(page)).toBe(true)
    await expect(page.getByRole('combobox', { name: 'Rounds' })).toHaveValue('10')
    // The made-up new version is still this one, so a second press goes ahead: here, as far as the blocked map.
    await page.evaluate(() => (window.stillHere = true))
    const check = page.waitForResponse('**/?new-version-check')
    await page.getByRole('button', { name: 'Start game' }).click()
    await check
    await page.waitForTimeout(300)
    expect(await loadedAgain(page)).toBe(false)
  })

  test("it doesn't reload when nothing has changed", async ({ page }) => {
    const check = page.waitForResponse('**/?new-version-check')
    await away(page, 30)
    await check
    await page.waitForTimeout(300)
    expect(await loadedAgain(page)).toBe(false)
  })
})
